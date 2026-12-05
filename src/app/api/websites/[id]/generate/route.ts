import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  assertCreditsAvailable,
  settleUsage,
  estimateCreditCost,
  InsufficientCreditsError,
  getCreditSummary,
} from '@/lib/tokens'
import { assertUserNotRateLimited, acquireGlobalSlot } from '@/lib/rate-limit'
import {
  callAiProvider,
  WEBSITE_EDIT_SYSTEM_PROMPT,
  WEBSITE_HTML_EDIT_SYSTEM_PROMPT,
  WEBSITE_HTML_SYSTEM_PROMPT,
} from '@/lib/ai/service'
import { sanitizeSiteHtml } from '@/lib/html-sanitize'
import { buildMultiPageSite } from '@/lib/ai/site-builder'
import { pageLimitForTier } from '@/lib/site-plan'
import { DEFAULT_MODEL_KEY, isValidModelKey, parseAllowedModels } from '@/lib/ai/models'

const bodySchema = z.object({
  prompt: z.string().min(1).max(8000),
  // Present for an edit of an already-generated site; absent for the first generation.
  mode: z.enum(['generate', 'edit']).default('generate'),
  // Which AI model to generate with - validated below against what the user's plan actually allows,
  // never trusted outright just because the client sent it.
  modelKey: z.string().optional(),
})

/**
 * This route implements the exact 8-step flow from the spec's AI credit system section:
 * 1. Verify account (session). 2. Verify subscription (implicit via credit balance row).
 * 3. Check remaining credits. 4. Reserve/estimate usage. 5. Call the AI provider.
 * 6. Read back actual usage. 7. Deduct it. 8. Save the result as a new website version.
 *
 * Every check reads from the database - nothing here ever trusts a credit count, plan, model
 * choice, or ownership claim the client sends in the request body.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  // Ownership check: a user can only ever generate/edit their own websites.
  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    include: { currentVersion: true },
  })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  const { prompt, mode, modelKey: requestedModelKey } = parsed.data

  // Which models this user's plan actually unlocks (e.g. Free is Gemini-Flash-only; Pro can switch
  // between Gemini Flash and Claude Haiku; Ultimate/Ultra get every model). A request for a model
  // the plan doesn't include is rejected outright, never silently downgraded or upgraded.
  const subscription = await db.userSubscription.findUnique({ where: { userId }, include: { plan: true } })
  const allowedModels = parseAllowedModels(subscription?.plan.allowedModels)
  const allowedKeys = allowedModels.map((m) => m.key)
  const modelKey = requestedModelKey && isValidModelKey(requestedModelKey) ? requestedModelKey : DEFAULT_MODEL_KEY
  if (!allowedKeys.includes(modelKey)) {
    return NextResponse.json(
      { error: 'model_not_available', message: 'Your plan doesn’t include this AI model.', allowedModels: allowedKeys },
      { status: 403 },
    )
  }

  try {
    await assertUserNotRateLimited(userId)
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 429 })
  }

  const kind = mode === 'edit' ? 'EDIT' : 'GENERATE'
  const estimated = estimateCreditCost(kind, prompt.length, modelKey)

  try {
    await assertCreditsAvailable(userId, estimated)
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return NextResponse.json(
        { error: 'out_of_credits', remaining: error.remaining, required: error.required },
        { status: 402 },
      )
    }
    throw error
  }

  await db.website.update({ where: { id: website.id }, data: { status: 'GENERATING' } })

  // New sites are written as complete HTML pages. Existing sites keep their own format: an HTML page
  // is edited as HTML, and an older structured-section site is edited with the section editor.
  const currentContent = website.currentVersion?.content as { customHtml?: unknown } | null | undefined
  const existingIsHtml = mode === 'edit' && typeof currentContent?.customHtml === 'string'
  const systemPrompt =
    mode === 'edit'
      ? existingIsHtml
        ? WEBSITE_HTML_EDIT_SYSTEM_PROMPT
        : WEBSITE_EDIT_SYSTEM_PROMPT
      : WEBSITE_HTML_SYSTEM_PROMPT

  let slot: Awaited<ReturnType<typeof acquireGlobalSlot>> | null = null
  let aiResult
  try {
    slot = await acquireGlobalSlot()
    aiResult =
      mode === 'generate'
        ? await buildMultiPageSite({ prompt, modelKey, pageLimit: pageLimitForTier(subscription?.plan.tier) })
        : await callAiProvider({
            kind,
            systemPrompt,
            userPrompt: prompt,
            modelKey,
            existingDocument: website.currentVersion?.content,
          })
  } catch (error) {
    await slot?.release()
    await db.website.update({ where: { id: website.id }, data: { status: 'FAILED' } })
    await settleUsage({
      userId,
      websiteId: website.id,
      kind,
      provider: process.env.AI_PROVIDER ?? 'openai',
      model: process.env.AI_MODEL ?? modelKey,
      modelKey,
      promptTokens: 0,
      completionTokens: 0,
      reservedTokens: estimated,
      succeeded: false,
      errorMessage: error instanceof Error ? error.message : 'Unknown AI provider error',
    })
    const status = (error as { status?: number })?.status
    return NextResponse.json(
      { error: 'Website generation failed - please try again.' },
      { status: status === 429 ? 429 : 502 },
    )
  }
  await slot.release()
  slot = null

  let document: unknown
  try {
    const parsed = JSON.parse(aiResult.content) as { html?: unknown; changeSummary?: unknown }
    if (typeof parsed?.html === 'string') {
      const safeHtml = sanitizeSiteHtml(parsed.html)
      if (!safeHtml.trim()) throw new Error('empty html')
      document = {
        customHtml: safeHtml,
        changeSummary: typeof parsed.changeSummary === 'string' ? parsed.changeSummary : undefined,
      }
    } else {
      document = parsed
    }
  } catch {
    await db.website.update({ where: { id: website.id }, data: { status: 'FAILED' } })
    await settleUsage({
      userId,
      websiteId: website.id,
      kind,
      provider: process.env.AI_PROVIDER ?? 'openai',
      model: aiResult.model,
      modelKey,
      promptTokens: aiResult.promptTokens,
      completionTokens: aiResult.completionTokens,
      reservedTokens: estimated,
      succeeded: false,
      errorMessage: 'AI provider returned non-JSON content',
    })
    return NextResponse.json({ error: 'Website generation returned an invalid result - please try again.' }, { status: 502 })
  }

  // Keep the person's manual layout: if an AI edit dropped the free-form elements, restore them from
  // the version it started from so a text change never silently undoes a moved button.
  if (mode === 'edit' && document && typeof document === 'object') {
    const prior = website.currentVersion?.content as { elements?: unknown; canvasHeight?: unknown } | null
    const next = document as { elements?: unknown; canvasHeight?: unknown }
    if (Array.isArray(prior?.elements) && prior.elements.length > 0 && !Array.isArray(next.elements)) {
      next.elements = prior.elements
      if (prior.canvasHeight !== undefined && next.canvasHeight === undefined) next.canvasHeight = prior.canvasHeight
    }
  }

  const version = await db.websiteVersion.create({
    data: {
      websiteId: website.id,
      label: mode === 'edit' ? 'Edit' : 'Initial generation',
      content: document as object,
      createdBy: kind,
      prompt,
    },
  })

  await db.website.update({
    where: { id: website.id },
    data: { currentVersionId: version.id, status: 'READY' },
  })

  const { creditsCharged } = await settleUsage({
    userId,
    websiteId: website.id,
    kind,
    provider: process.env.AI_PROVIDER ?? 'openai',
    model: aiResult.model,
    modelKey,
    promptTokens: aiResult.promptTokens,
    completionTokens: aiResult.completionTokens,
    reservedTokens: estimated,
    succeeded: true,
  })

  const creditSummary = await getCreditSummary(userId)

  return NextResponse.json({
    versionId: version.id,
    document,
    // Real, settled numbers from this call - never the earlier estimate - so the builder's chat
    // panel can show honest credit usage per spec Step 7 ("credit usage for the current operation").
    creditsUsedThisCall: creditsCharged,
    creditsRemaining: creditSummary?.creditsRemaining ?? null,
    modelUsed: modelKey,
  })
}
