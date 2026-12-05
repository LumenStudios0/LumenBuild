// How many pages a generated site may have, by subscription tier. Higher tiers get bigger builds.
export const PAGE_LIMIT_BY_TIER: Record<string, number> = {
  FREE: 4,
  PRO: 8,
  ULTIMATE: 12,
  ULTRA: 20,
}

export function pageLimitForTier(tier: string | null | undefined): number {
  return PAGE_LIMIT_BY_TIER[tier ?? 'FREE'] ?? PAGE_LIMIT_BY_TIER.FREE
}
