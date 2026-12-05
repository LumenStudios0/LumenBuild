// LumenBuild's cut of every shop purchase, taken as a Stripe application fee on the destination charge.
// Rates are basis points (1 bp = 0.01%) so fractional rates like 0.5% stay exact. Pure helpers only:
// this file is imported by client components too, so it must not import the database.
export const STORE_FEE_BPS_BY_TIER = {
  FREE: 300,
  PRO: 300,
  ULTIMATE: 50,
  ULTRA: 50,
} as const

export const DEFAULT_STORE_FEE_BPS = 300

export function feeBpsForTier(tier: string | null | undefined): number {
  return (STORE_FEE_BPS_BY_TIER as Record<string, number>)[tier ?? 'FREE'] ?? DEFAULT_STORE_FEE_BPS
}

export function platformFeeFor(grossCents: number, bps: number): number {
  return Math.round((grossCents * bps) / 10_000)
}

export function feePercentLabel(bps: number): string {
  return `${bps / 100}%`
}

// The owner's account pays Stripe's card processing fee on every sale (on_behalf_of). This is Stripe's standard
// US card rate, used as the per-sale estimate. International or premium cards cost more, so the real fee can differ.
export const STRIPE_ESTIMATE_BPS = 290
export const STRIPE_ESTIMATE_FIXED_CENTS = 30

export function stripeFeeEstimateFor(grossCents: number): number {
  return platformFeeFor(grossCents, STRIPE_ESTIMATE_BPS) + STRIPE_ESTIMATE_FIXED_CENTS
}
