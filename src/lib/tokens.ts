import { db } from '@/lib/db'
import type { AiUsageKind } from '@prisma/client'

export class InsufficientTokensError extends Error {
  constructor(public remaining: number, public required: number) {
    super(`Not enough AI tokens: ${remaining} remaining, ~${required} required for this request.`)
    this.name = 'InsufficientTokensError'
  }
}

/**
 * Rough, conservative upper-bound estimate of tokens a request will cost, used only to decide
 * whether to even attempt the call. The real, final deduction always comes from what the AI
 * provider actually reports back (see settleUsage) - this estimate is never charged on its own.
 */
export function estimateTokenCost(kind: AiUsageKind, promptLength: number): number {
  const base = { GENERATE: 6000, EDIT: 2500, SECTION_GENERATE: 1500, CONTENT_REWRITE: 800, LAYOUT_MODIFY: 1200 }[kind]
  return base + Math.ceil(promptLength / 3)
}

/**
 * Step 1-4 of the token flow in the spec: verify the user has enough balance left for a
 * conservative estimate of this request, BEFORE any AI provider call is made. Never trust a token
 * count the client sends - this reads the current balance straight from the database.
 *
 * Does not deduct anything by itself; call settleUsage() after the AI call completes with the
 * real usage. This just gates whether the call is allowed to happen at all.
 */
export async function assertTokensAvailable(userId: string, estimatedTokens: number) {
  const balance = await db.aiTokenBalance.findUnique({ where: { userId } })
  if (!balance) throw new Error(`User ${userId} has no token balance row - account was not provisioned correctly.`)

  await maybeResetTokenBalance(userId, balance)

  const remaining = balance.monthlyAllowance - balance.tokensUsed
  if (remaining < estimatedTokens) {
    throw new InsufficientTokensError(Math.max(0, remaining), estimatedTokens)
  }
}

/**
 * Step 5-7: after the AI provider call returns, record exactly what it reported and deduct that
 * real amount - not the earlier estimate. Wrapped in a single transaction with the usage record so
 * a crash can never deduct tokens without a matching audit row, or vice versa.
 */
export async function settleUsage(params: {
  userId: string
  websiteId?: string
  kind: AiUsageKind
  provider: string
  model: string
  promptTokens: number
  completionTokens: number
  reservedTokens: number
  succeeded: boolean
  errorMessage?: string
}) {
  const totalTokens = params.promptTokens + params.completionTokens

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
        succeeded: params.succeeded,
        errorMessage: params.errorMessage,
      },
    }),
    // Failed calls still deduct nothing - only a successful generation costs the user tokens.
    ...(params.succeeded
      ? [
          db.aiTokenBalance.update({
            where: { userId: params.userId },
            data: { tokensUsed: { increment: totalTokens } },
          }),
        ]
      : []),
    db.systemLog.create({
      data: {
        userId: params.userId,
        category: 'AI_TOKEN_USAGE',
        message: params.succeeded
          ? `Used ${totalTokens} tokens (${params.kind})`
          : `AI request failed (${params.kind}): ${params.errorMessage ?? 'unknown error'}`,
        metadata: { websiteId: params.websiteId, model: params.model },
      },
    }),
  ])
}

// Resets happen on whatever cadence the user's plan specifies - most plans refill every 30 days
// (720 hours), but a plan can set a much shorter one (Ultra refills every 4 hours). This reads
// refillIntervalHours straight off the balance row rather than assuming "monthly" everywhere, so a
// plan with a different cadence doesn't need special-casing here.
async function maybeResetTokenBalance(
  userId: string,
  balance: { periodEnd: Date; monthlyAllowance: number; refillIntervalHours: number },
) {
  if (balance.periodEnd > new Date()) return

  const now = new Date()
  const nextPeriodEnd = new Date(now.getTime() + balance.refillIntervalHours * 60 * 60 * 1000)

  await db.aiTokenBalance.update({
    where: { userId },
    data: { tokensUsed: 0, periodStart: now, periodEnd: nextPeriodEnd },
  })
}

export async function getTokenSummary(userId: string) {
  const balance = await db.aiTokenBalance.findUnique({ where: { userId } })
  if (!balance) return null
  return {
    monthlyAllowance: balance.monthlyAllowance,
    tokensUsed: balance.tokensUsed,
    tokensRemaining: Math.max(0, balance.monthlyAllowance - balance.tokensUsed),
    periodEnd: balance.periodEnd,
    refillIntervalHours: balance.refillIntervalHours,
  }
}
