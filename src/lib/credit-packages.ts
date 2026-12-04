// One-off AI credit top-ups, bought on top of whatever a user's plan already includes. Beta: no
// real billing is wired up yet (same as subscription upgrades - see UpgradeButton/SubscribeButton),
// so these are priced and listed for real, but buying one shows the same "still being worked on"
// notice until Lumen staff turn on real payments.
export interface CreditPackage {
  id: string
  credits: number
  priceCents: number
}

// Priced at roughly a dime a credit, with a small discount at the bigger sizes.
export const CREDIT_PACKAGES: CreditPackage[] = [
  { id: 'credits-50', credits: 50, priceCents: 500 },
  { id: 'credits-120', credits: 120, priceCents: 1000 },
  { id: 'credits-300', credits: 300, priceCents: 2000 },
  { id: 'credits-750', credits: 750, priceCents: 4500 },
  { id: 'credits-2000', credits: 2000, priceCents: 10000 },
  { id: 'credits-5000', credits: 5000, priceCents: 20000 },
]

export const CUSTOM_CREDIT_MIN_CENTS = 500 // $5 minimum
export const CUSTOM_CREDIT_RATE_CENTS_PER_CREDIT = 10 // same ~10c/credit rate as the packages above

export function creditsForCustomAmountCents(amountCents: number): number {
  return Math.floor(amountCents / CUSTOM_CREDIT_RATE_CENTS_PER_CREDIT)
}
