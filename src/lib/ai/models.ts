// The models LumenBuild can generate with, and how fast each one burns through a user's credit
// balance. This is the one place that answers "what does a credit cost with this model" - every
// other file (tokens.ts, the subscription/usage pages, the admin plan editor) reads from here
// instead of hardcoding a number, so adding a model or re-pricing one never means hunting through
// the app.
//
// Currently only Gemini 4 Hydrogen is offered. Its tokensPerCredit is the credit baseline for now.
export interface AiModelConfig {
  key: string
  label: string
  provider: string
  /** The actual provider-side model string passed to the AI API. */
  providerModel: string
  /** Raw LLM tokens that equal one credit on this model. Lower = more expensive = drains faster. */
  tokensPerCredit: number
  description: string
}

export const AI_MODELS: Record<string, AiModelConfig> = {
  'gemini-hydrogen': {
    key: 'gemini-hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'google',
    // Confirmed present in the Google AI Studio model list for the LumenBuild key.
    providerModel: 'gemini-4-hydrogen',
    tokensPerCredit: 10_000,
    description: 'Google\'s newest and most capable Gemini model.',
  },
}

export const DEFAULT_MODEL_KEY = 'gemini-hydrogen'

/** Ordered worst-to-best. Only one model is offered right now. */
export const MODEL_ORDER = ['gemini-hydrogen']

export function isValidModelKey(key: string): key is keyof typeof AI_MODELS {
  return key in AI_MODELS
}

/**
 * Converts a real token count from the AI provider into the number of credits it costs the user.
 * Every AI action costs at least 1 credit, even a tiny one - "all AI use one credit" per the spec -
 * and scales up from there the more tokens (or the more powerful a model) it took.
 */
export function creditsForTokens(modelKey: string, totalTokens: number): number {
  const config = AI_MODELS[modelKey] ?? AI_MODELS[DEFAULT_MODEL_KEY]
  return Math.max(1, Math.ceil(totalTokens / config.tokensPerCredit))
}

/**
 * Which models a plan's `allowedModels` JSON column actually unlocks, validated against AI_MODELS.
 * Plans still storing retired model keys fall back to the default model, so nobody is left with none.
 */
export function parseAllowedModels(allowedModels: unknown): AiModelConfig[] {
  const keys = Array.isArray(allowedModels) ? allowedModels : [DEFAULT_MODEL_KEY]
  const valid = keys.filter((k): k is string => typeof k === 'string' && isValidModelKey(k)).map((k) => AI_MODELS[k])
  return valid.length > 0 ? valid : [AI_MODELS[DEFAULT_MODEL_KEY]]
}
