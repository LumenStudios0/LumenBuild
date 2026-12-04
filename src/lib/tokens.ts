import { db } from '@/lib/db'
import type { AiUsageKind } from '@prisma/client'
import { creditsForTokens, DEFAULT_MODEL_KEY } from '@/lib/ai/models'

export class InsufficientCreditsError extends Error {
  constructor(public remaining: number, public required: number) {
    super(`Not enough AI credits: ${remaining} remaining, ~${required} required for this request.`)
    this.name = 'InsufficientCreditsError'
  }
}

/**
 * Rough, conservative upper-bound estimate of the CREDITS a request will cost, used only to decide
 * whether to even attempt the call. The real, final deduction always comes from what the AI
 * provider actually reports back (see settleUsage) - this estimate is never charged on its own.
 * Estimated in raw tokens first (model-independent shape of the request), then converted through
 * the chosen model's rate, so a Sonnet estimate costs more credits than the same request on Gemini.
 */
export function estimateCreditCost(kind: AiUsageKind, promptLength: number, modelKey: string = DEFAULT_MODEL_KEY): number {
  const base = { GENERATE: 6000, EDIT: 2500, SECTION_GENERATE: 1500, CONTENT_REWRITE: 800, LAYOUT_MODIFY: 1200 }[kind]
  const estimatedTokens = base + Math.ceil(promptLength / 3)
  return creditsForTokens(modelKey, estimatedTokens)
}

/**
 * Step 1-4 of the credit flow in the spec: verify the user has enough balance left for a
 * conservative estimate of this request, BEFORE any AI provider call is made. Never trust a credit
 * count the client sends - this reads the current balance straight from the database.
 *
 * Does not deduct anything by itself; call settleUsage() after the AI call completes with the
 * real usage. This just gates whether the call is allowed to happen at all.
 */
export async function assertCreditsAvailable(userId: string, estimatedCredits: number) {
  const balance = await db.aiCreditBalance.findUnique({ where: { userId } })
  if (!balance) throw new Error(`User ${userId} has no credit balance row - account was not provisioned correctly.`)

  await maybeResetCreditBalance(userId, balance)

  const remaining = balance.monthlyAllowance - balance.creditsUsed
  if (remaining < estimatedCredits) {
    throw new InsufficientCreditsError(Math.max(0, remaining), estimatedCredits)
  }
}

/**
 * Step 5-7: after the AI provider call returns, record exactly what it reported (raw tokens, for
 * auditing) and convert that into the real credit cost for the model actually used - not the
 * earlier estimate, and not a flat per-call price. Wrapped in a single transaction with the usage
 * record so a crash can never deduct credits without a matching audit row, or vice versa.
 */
export async function settleUsage(params: {
  userId: string
  websiteId?: string
  kind: AiUsageKind
  provider: string
  model: string
  /** Which AI_MODELS key this call used - drives the credit rate. Defaults to the baseline model. */
  modelKey?: string
  promptTokens: number
  completionTokens: number
  reservedTokens: number
  succeeded: boolean
  errorMessage?: string
}) {
  const totalTokens = params.promptTokens + params.completionTokens
  const creditsCharged = params.succeeded ? creditsForTokens(params.modelKey ?? DEFAULT_MODEL_KEY, totalTokens) : 0

  await db.$transaction([
    db.aiUsageRecord.create({
      data: {
        userId: params.userId,
        websiteId: params.websiteId,
        kind: params.kind,
        provider: params.provider,
        model: params.model,
        promptTokens: params.promptTokens,
        completionTokens: params.completionTokens,
        totalTokens,
        reservedTokens: params.reservedTokens,
        creditsCharged,
        succeeded: params.succeeded,
        errorMessage: params.errorMessage,
      },
    }),
    // Failed calls still deduct nothing - only a successful generation costs the user credits.
    ...(params.succeeded
      ? [
          db.aiCreditBalance.update({
            where: { userId: params.userId },
            data: { creditsUsed: { increment: creditsCharged } },
          }),
        ]
      : []),
    db.systemLog.create({
      data: {
        userId: params.userId,
        category: 'AI_CREDIT_USAGE',
        message: params.succeeded
          ? `Used ${creditsCharged} credit${creditsCharged === 1 ? '' : 's'} on ${params.model} (${params.kind})`
          : `AI request failed (${params.kind}): ${params.errorMessage ?? 'unknown error'}`,
        metadata: { websiteId: params.websiteId, model: params.model, totalTokens },
      },
    }),
  ])

  return { creditsCharged, totalTokens }
}

// Resets happen on whatever cadence the user's plan specifies - most plans refill every 30 days
// (720 hours), but a plan can set a much shorter one (Ultra refills every 4 hours). This reads
// refillIntervalHours straight off the balance row rather than assuming "monthly" everywhere, so a
// plan with a different cadence doesn't need special-casing here.
async function maybeResetCreditBalance(
  userId: string,
  balance: { periodEnd: Date; monthlyAllowance: number; refillIntervalHours: number },
) {
  if (balance.periodEnd > new Date()) return

  const now = new Date()
  const nextPeriodEnd = new Date(now.getTime() + balance.refillIntervalHours * 60 * 60 * 1000)

  await db.aiCreditBalance.update({
    where: { userId },
    data: { creditsUsed: 0, periodStart: now, periodEnd: nextPeriodEnd },
  })
}

export async function getCreditSummary(userId: string) {
  const balance = await db.aiCreditBalance.findUnique({ where: { userId } })
  if (!balance) return null
  return {
    monthlyAllowance: balance.monthlyAllowance,
    creditsUsed: balance.creditsUsed,
    creditsRemaining: Math.max(0, balance.monthlyAllowance - balance.creditsUsed),
    periodEnd: balance.periodEnd,
    refillIntervalHours: balance.refillIntervalHours,
  }
}
