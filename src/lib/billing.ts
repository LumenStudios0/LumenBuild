import Stripe from 'stripe'

// Test-mode Stripe price IDs from the "New business" test account. Each one maps to a plan tier
// and billing period. Prices in Stripe can't be edited, so changing an amount means adding a new
// price ID here.
export type BillingPeriod = 'monthly' | 'quarterly'

export interface PriceInfo {
  tier: 'PRO' | 'ULTIMATE' | 'ULTRA'
  period: BillingPeriod
  amountCents: number
  months: number
}

export const PRICE_INFO: Record<string, PriceInfo> = {
  price_1Uj4oAIBGoYiR0Uc6xjTm5Za: { tier: 'PRO', period: 'monthly', amountCents: 499, months: 1 },
  price_1UjA8nIBGoYiR0Ucbt78OKLz: { tier: 'PRO', period: 'quarterly', amountCents: 1422, months: 3 },
  price_1UjA8iIBGoYiR0UcwZiAeue8: { tier: 'ULTRA', period: 'monthly', amountCents: 2500, months: 1 },
  price_1UjA8pIBGoYiR0Ucvqan86aq: { tier: 'ULTRA', period: 'quarterly', amountCents: 7125, months: 3 },
  price_1UjA8oIBGoYiR0UccgydFYOj: { tier: 'ULTIMATE', period: 'quarterly', amountCents: 2847, months: 3 },
  price_1Uj4oBIBGoYiR0UcbjTTIVKW: { tier: 'ULTIMATE', period: 'monthly', amountCents: 999, months: 1 },
}

// Monthly prices are listed in the order the subscription page shows them, one per tier.
export const SUBSCRIPTION_PRICE_IDS: Record<string, { monthly: string; quarterly?: string }> = {
  PRO: { monthly: 'price_1Uj4oAIBGoYiR0Uc6xjTm5Za', quarterly: 'price_1UjA8nIBGoYiR0Ucbt78OKLz' },
  ULTIMATE: { monthly: 'price_1Uj4oBIBGoYiR0UcbjTTIVKW', quarterly: 'price_1UjA8oIBGoYiR0UccgydFYOj' },
  ULTRA: { monthly: 'price_1UjA8iIBGoYiR0UcwZiAeue8', quarterly: 'price_1UjA8pIBGoYiR0Ucvqan86aq' },
}

// Keys are read at runtime from deploy/.env, never from NEXT_PUBLIC_* (those get baked in at build).
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set')
  return new Stripe(key)
}

export function getPublishableKey(): string {
  const key = process.env.STRIPE_PUBLISHABLE_KEY
  if (!key) throw new Error('STRIPE_PUBLISHABLE_KEY is not set')
  return key
}
