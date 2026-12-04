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

function getClient(provider: string) {
  if (provider !== 'openai') {
    // Anthropic (Claude Haiku/Sonnet) and Google (Gemini Flash) aren't wired up yet - that needs
    // their SDKs installed and an API key set per-provider. Until then this throws instead of
    // silently falling back to a different model than the one the user picked.
    throw new Error(
      `AI provider "${provider}" is not wired up yet in src/lib/ai/service.ts - add its SDK and API key to enable this model.`,
    )
  }
  if (!process.env.AI_API_KEY) {
    throw new Error('AI_API_KEY is not configured - this request cannot be served until Lumen staff set it.')
  }
  return new OpenAI({ apiKey: process.env.AI_API_KEY })
}

const TIMEOUT_MS = 60_000
const MAX_RETRIES = 2

/**
 * The one function every AI-touching feature (generate/edit/section-generate/content-rewrite/
 * layout-modify) goes through. Runs entirely server-side - callers never see or need the API key.
 */
export async function callAiProvider(params: AiCallParams): Promise<AiCallResult> {
  const modelConfig = AI_MODELS[params.modelKey ?? ''] ?? AI_MODELS[DEFAULT_MODEL_KEY]
  const client = getClient(modelConfig.provider)
  // process.env.AI_MODEL, if set, overrides the provider-side model string for local testing -
  // otherwise this uses whatever modelKey resolved to above.
  const model = process.env.AI_MODEL ?? modelConfig.providerModel

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: 'system', content: params.systemPrompt },
  ]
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
      // Only retry on rate limits / transient server errors, and back off each time.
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

Output strict JSON only, in the same shape the input document uses, plus a "changeSummary" field: a short (one sentence) plain-English note describing specifically what you changed - e.g. "Changed the theme to purple and black, and enlarged the hero section." Never describe a change you didn't actually make.`
