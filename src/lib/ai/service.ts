import OpenAI from 'openai'
import type { AiUsageKind } from '@prisma/client'
import { AI_MODELS, DEFAULT_MODEL_KEY } from '@/lib/ai/models'

// Single point where the AI provider/model is chosen, so swapping providers later never means
// hunting through the app for hardcoded model strings. Which provider/model a given call uses now
// comes from the user's selected model (AiModelConfig, see src/lib/ai/models.ts), keyed to
// per-provider API keys from env (.env.example), set by Lumen staff, not end users.
export interface AiCallResult {
  content: string
  promptTokens: number
  completionTokens: number
  model: string
}

export interface AiCallParams {
  kind: AiUsageKind
  systemPrompt: string
  userPrompt: string
  /** Which of AI_MODELS to generate with - defaults to the free-tier baseline model. */
  modelKey?: string
  /** Prior website document, included for EDIT-type calls so the AI modifies instead of starting over. */
  existingDocument?: unknown
}

const TIMEOUT_MS = 60_000
const MAX_RETRIES = 2

function buildUserContent(params: AiCallParams): string {
  if (!params.existingDocument) return params.userPrompt
  return `Current website document (modify this, do not discard unrelated parts):\n${JSON.stringify(params.existingDocument)}\n\n${params.userPrompt}`
}

async function callOpenAi(params: AiCallParams, model: string): Promise<AiCallResult> {
  if (!process.env.AI_API_KEY) {
    throw new Error('AI_API_KEY is not configured - this request cannot be served until Lumen staff set it.')
  }
  const client = new OpenAI({ apiKey: process.env.AI_API_KEY })

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [{ role: 'system', content: params.systemPrompt }]
  if (params.existingDocument) {
    messages.push({
      role: 'system',
      content: `Current website document (modify this, do not discard unrelated parts):\n${JSON.stringify(params.existingDocument)}`,
    })
  }
  messages.push({ role: 'user', content: params.userPrompt })

  let lastError: unknown
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await client.chat.completions.create(
        { model, messages, response_format: { type: 'json_object' } },
        { timeout: TIMEOUT_MS },
      )
      const choice = response.choices[0]
      if (!choice?.message?.content) throw new Error('AI provider returned an empty response')
      return {
        content: choice.message.content,
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
        model,
      }
    } catch (error) {
      lastError = error
      const status = (error as { status?: number })?.status
      if (status === 429 || (status && status >= 500)) {
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
        continue
      }
      throw error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('AI provider call failed after retries')
}

/**
 * Google's Generative Language API (Gemini) over plain REST - no SDK dependency, since this
 * project can't install one from this environment. Lumen staff set GOOGLE_AI_API_KEY (the key
 * this calls with) in env; it's never read anywhere else and never sent to the client.
 */
async function callGeminiWithKey(apiKey: string, params: AiCallParams, model: string): Promise<AiCallResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
  const body = {
    systemInstruction: { parts: [{ text: params.systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: buildUserContent(params) }] }],
    generationConfig: { responseMimeType: 'application/json' },
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!response.ok) {
      const errorText = await response.text().catch(() => '')
      const error = new Error(`Google AI request failed (${response.status}): ${errorText.slice(0, 500)}`) as Error & {
        status?: number
      }
      error.status = response.status
      throw error
    }

    const data = await response.json()
    const text: string | undefined = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
    if (!text) throw new Error('AI provider returned an empty response')

    return {
      content: text,
      promptTokens: data?.usageMetadata?.promptTokenCount ?? 0,
      completionTokens: data?.usageMetadata?.candidatesTokenCount ?? 0,
      model,
    }
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Google's Generative Language API (Gemini) over plain REST - no SDK dependency, since this
 * project can't install one from this environment. Lumen staff set GOOGLE_AI_API_KEY (and
 * optionally GOOGLE_AI_API_KEY_2 as a second key - e.g. a different project's quota) in env;
 * neither is read anywhere else or ever sent to the client. If the first key is rate-limited
 * (429) or the service errors (5xx), this falls back to the second key before giving up, then
 * retries both with backoff.
 */
async function callGoogleGemini(params: AiCallParams, model: string): Promise<AiCallResult> {
  const keys = [process.env.GOOGLE_AI_API_KEY, process.env.GOOGLE_AI_API_KEY_2].filter((k): k is string => Boolean(k))
  if (keys.length === 0) {
    throw new Error('GOOGLE_AI_API_KEY is not configured - this request cannot be served until Lumen staff set it.')
  }

  let lastError: unknown
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    for (const key of keys) {
      try {
        return await callGeminiWithKey(key, params, model)
      } catch (error) {
        lastError = error
        const status = (error as { status?: number })?.status
        // Only worth trying the other key (or retrying) for rate limits / transient server
        // errors - anything else (bad request, invalid key, etc.) fails immediately.
        if (status !== 429 && !(status && status >= 500)) throw error
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
  }
  throw lastError instanceof Error ? lastError : new Error('AI provider call failed after retries')
}

/**
 * The one function every AI-touching feature (generate/edit/section-generate/content-rewrite/
 * layout-modify) goes through. Runs entirely server-side - callers never see or need an API key.
 */
export async function callAiProvider(params: AiCallParams): Promise<AiCallResult> {
  const modelConfig = AI_MODELS[params.modelKey ?? ''] ?? AI_MODELS[DEFAULT_MODEL_KEY]
  // process.env.AI_MODEL, if set, overrides the provider-side model string for local testing -
  // otherwise this uses whatever modelKey resolved to above.
  const model = process.env.AI_MODEL ?? modelConfig.providerModel

  if (modelConfig.provider === 'openai') return callOpenAi(params, model)
  if (modelConfig.provider === 'google') return callGoogleGemini(params, model)

  // Anthropic (Claude Haiku/Sonnet) isn't wired up yet - that needs its SDK or a REST
  // implementation plus an API key. Until then this throws instead of silently falling back to a
  // different model than the one the user picked.
  throw new Error(
    `AI provider "${modelConfig.provider}" is not wired up yet in src/lib/ai/service.ts - add its API integration and key to enable this model.`,
  )
}

export const WEBSITE_GENERATION_SYSTEM_PROMPT = `You are Lumen Build's website generation engine. You build Minecraft server websites as structured JSON documents, never raw HTML the user has to edit by hand.

Output strict JSON only, matching this shape:
{
  "theme": { "primaryColor": string, "backgroundColor": string, "font": string },
  "sections": [ { "type": string, "props": object } ],
  "changeSummary": string
}

Valid section types: "nav", "hero", "serverInfo", "serverStatus", "store", "voting", "staff", "discord", "faq", "footer", and any other clearly-named type the request calls for. Only include a section if the user's request or server description actually supports it - do not pad the output with sections the user didn't ask for and has no content for.

Never invent a server IP, Discord invite, or store URL the user did not provide - leave those fields empty/null rather than fabricating them.

"changeSummary" is a short (one sentence) plain-English note describing what you built, shown to the user in the chat - e.g. "Built a hero, server status, and store section with a purple/black theme."`

export const WEBSITE_EDIT_SYSTEM_PROMPT = `You are Lumen Build's website editing engine. You are given the website's current structured JSON document and an edit instruction. Return the complete, updated JSON document in the same shape, with ONLY the requested change applied - preserve every section, color, and piece of copy the user did not ask to change.

Output strict JSON only, in the same shape the input document uses, plus a "changeSummary" field: a short (one sentence) plain-English note describing specifically what you changed - e.g. "Changed the theme to purple and black, and enlarged the hero section." Never describe a change you didn't actually make.

Some documents include a free-form "elements" array and a "canvasHeight" (px). Those are placed by the person in the visual editor on a 1200px-wide canvas. Each element is {"id", "kind": "heading" | "text" | "button" | "image" | "box", "x", "y", "width", "height", "text"?, "href"?, "src"?} in px. When a document has elements: keep every existing element's id and position unless the person asked to move or resize it, change only the elements the request names, give any new element a new unique id and an empty spot on the canvas, and return "sections": [] so nothing is duplicated.`
