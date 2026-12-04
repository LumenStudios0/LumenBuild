// The models LumenBuild can generate with, and how fast each one burns through a user's credit
// balance. This is the one place that answers "what does a credit cost with this model" - every
// other file (tokens.ts, the subscription/usage pages, the admin plan editor) reads from here
// instead of hardcoding a number, so adding a model or re-pricing one never means hunting through
// the app.
//
// Conversion baseline (per the spec): 1,000,000 old raw-token allowance = 100 new credits, i.e.
// 10,000 raw tokens = 1 credit on the cheapest model. Stronger models cost more credits for the
// same number of raw tokens, so a balance drains faster the more powerful a model the user picks.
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
  'gemini-flash-2.5': {
    key: 'gemini-flash-2.5',
    label: 'Gemini Flash 2.5',
    provider: 'google',
    providerModel: 'gemini-2.5-flash',
    tokensPerCredit: 10_000, // baseline rate - every plan's credit math is pegged to this one
    description: 'Fast and efficient. Included free, on every plan.',
  },
  'claude-haiku': {
    key: 'claude-haiku',
    label: 'Claude Haiku',
    provider: 'anthropic',
    providerModel: 'claude-haiku-5-5',
    tokensPerCredit: Math.round(10_000 / 3), // ~3x the credit cost of Gemini Flash for the same tokens
    description: 'Sharper edits and reasoning, at a moderate credit cost.',
  },
  'claude-sonnet': {
    key: 'claude-sonnet',
    label: 'Claude Sonnet',
    provider: 'anthropic',
    providerModel: 'claude-sonnet-5',
    tokensPerCredit: Math.round(10_000 / 10), // ~10x the credit cost of Gemini Flash for the same tokens
    description: 'Strong reasoning and edits. Burns credits fast.',
  },
  'claude-opus': {
    key: 'claude-opus',
    label: 'Claude Opus 5.5',
    provider: 'anthropic',
    providerModel: 'claude-opus-5-5',
    tokensPerCredit: Math.round(10_000 / 20), // ~20x the credit cost of Gemini Flash for the same tokens
    description: 'Our top Claude model. Burns credits fastest.',
  },
  'gemini-hydrogen': {
    key: 'gemini-hydrogen',
    label: 'Gemini 4 Hydrogen',
    provider: 'google',
    // Unverified: confirm this exact API model string in Google AI Studio before going live.
    providerModel: 'gemini-4-hydrogen',
    tokensPerCredit: Math.round(10_000 / 5), // ~5x the credit cost of Gemini Flash for the same tokens
    description: 'Google\'s newest and most capable Gemini model.',
  },
}

export const DEFAULT_MODEL_KEY = 'gemini-flash-2.5'

/** Ordered cheapest-to-most-powerful, so "and all the ones below" is just an array slice. */
export const MODEL_ORDER = ['gemini-flash-2.5', 'claude-haiku', 'gemini-hydrogen', 'claude-sonnet', 'claude-opus']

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

/** Which models a plan's `allowedModels` JSON column actually unlocks, validated against AI_MODELS. */
export function parseAllowedModels(allowedModels: unknown): AiModelConfig[] {
  const keys = Array.isArray(allowedModels) ? allowedModels : [DEFAULT_MODEL_KEY]
  return keys.filter((k): k is string => typeof k === 'string' && isValidModelKey(k)).map((k) => AI_MODELS[k])
}
