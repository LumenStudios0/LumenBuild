// One-off AI credit top-ups, bought on top of whatever a user's plan already includes. Beta: no
// real billing is wired up yet (same as subscription upgrades - see UpgradeButton/SubscribeButton),
// so these are priced and listed for real; the buy buttons open Stripe test-mode links for now
// until Lumen staff turn on real payments.
export interface CreditPackage {
  id: string
  credits: number
  priceCents: number
}

// Priced at roughly 11 cents a credit, with a small discount at the bigger sizes.
export const CREDIT_PACKAGES: CreditPackage[] = [
  { id: 'credits-45', credits: 45, priceCents: 500 },
  { id: 'credits-108', credits: 108, priceCents: 1000 },
  { id: 'credits-270', credits: 270, priceCents: 2000 },
  { id: 'credits-675', credits: 675, priceCents: 4500 },
  { id: 'credits-1800', credits: 1800, priceCents: 10000 },
  { id: 'credits-4500', credits: 4500, priceCents: 20000 },
]

export const CUSTOM_CREDIT_MIN_CENTS = 500 // $5 minimum
export const CUSTOM_CREDIT_RATE_CENTS_PER_CREDIT = 11 // same ~11c/credit rate as the packages above

export function creditsForCustomAmountCents(amountCents: number): number {
  return Math.floor(amountCents / CUSTOM_CREDIT_RATE_CENTS_PER_CREDIT)
}
