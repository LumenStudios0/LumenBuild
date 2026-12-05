import type Stripe from 'stripe'
import { getStripe } from '@/lib/billing'

// Reads the owner's Stripe Connect account: what Stripe needs from them, their balance, where payouts go,
// and the payouts and balance movements. Each call is independent, so one failure does not hide the rest.
// LumenBuild only reads these; it never stores bank details. Only the bank name and last four digits are shown.

export interface WalletBank {
  bankName: string | null
  last4: string | null
  currency: string
  status: string
}

export interface WalletPayout {
  id: string
  amountCents: number
  currency: string
  status: string
  createdAt: Date
  arrivalDate: Date | null
  failure: string | null
}

export interface WalletMovement {
  id: string
  type: string
  label: string
  grossCents: number
  feeCents: number
  netCents: number
  createdAt: Date
  availableOn: Date
  settling: boolean
}

export interface WalletSnapshot {
  connected: boolean
  ready: boolean
  payoutsEnabled: boolean
  chargesEnabled: boolean
  needs: string[]
  disabledReason: string | null
  schedule: string | null
  currency: string
  availableCents: number
  settlingCents: number
  paidOut30Cents: number
  nextPayout: WalletPayout | null
  bank: WalletBank | null
  payouts: WalletPayout[]
  movements: WalletMovement[]
  errors: string[]
}

const TYPE_LABELS: Record<string, string> = {
  charge: 'Sale',
  payment: 'Sale',
  transfer: 'Transfer in',
  payout: 'Payout',
  payout_failure: 'Payout returned',
  refund: 'Refund',
  payment_refund: 'Refund',
  adjustment: 'Adjustment',
  stripe_fee: 'Stripe fee',
  application_fee: 'Platform fee',
}

// Stripe's requirement codes, in plain words. Anything not listed is tidied up automatically.
const NEED_LABELS: Record<string, string> = {
  external_account: 'A bank account to receive payouts',
  'tos_acceptance.date': 'Accept Stripe’s terms',
  'individual.verification.document': 'An identity document',
  'individual.verification.additional_document': 'A second identity document',
  'business_profile.url': 'Your business website or social link',
  'company.tax_id': 'A tax ID for the business',
}

function prettyNeed(code: string): string {
  return NEED_LABELS[code] ?? code.replace(/[._]/g, ' ').replace(/\s+/g, ' ').trim()
}

function describeSchedule(schedule: Stripe.Account.Settings.Payouts.Schedule | undefined): string | null {
  if (!schedule) return null
  switch (schedule.interval) {
    case 'daily':
      return 'Stripe pays out automatically every day'
    case 'weekly':
      return `Stripe pays out every week on ${schedule.weekly_anchor ?? 'a set day'}`
    case 'monthly':
      return `Stripe pays out every month on day ${schedule.monthly_anchor ?? '?'}`
    case 'manual':
      return 'Payouts are manual: you request them yourself'
    default:
      return null
  }
}

export async function getWallet(stripeAccountId: string | null, storedReady: boolean): Promise<WalletSnapshot> {
  const empty: WalletSnapshot = {
    connected: false,
    ready: false,
    payoutsEnabled: false,
    chargesEnabled: false,
    needs: [],
    disabledReason: null,
    schedule: null,
    currency: 'usd',
    availableCents: 0,
    settlingCents: 0,
    paidOut30Cents: 0,
    nextPayout: null,
    bank: null,
    payouts: [],
    movements: [],
    errors: [],
  }
  if (!stripeAccountId) return { ...empty, ready: storedReady }

  const stripe = getStripe()
  const opts = { stripeAccount: stripeAccountId }
  const [accountRes, balanceRes, payoutsRes, txRes, bankRes] = await Promise.allSettled([
    stripe.accounts.retrieve(stripeAccountId),
    stripe.balance.retrieve({}, opts),
    stripe.payouts.list({ limit: 12 }, opts),
    stripe.balanceTransactions.list({ limit: 40 }, opts),
    stripe.accounts.listExternalAccounts(stripeAccountId, { object: 'bank_account', limit: 3 }),
  ])

  const errors: string[] = []
  const note = (label: string, r: PromiseSettledResult<unknown>) => {
    if (r.status === 'rejected') errors.push(`${label}: ${r.reason instanceof Error ? r.reason.message : 'unavailable'}`)
  }
  note('Account', accountRes)
  note('Balance', balanceRes)
  note('Payouts', payoutsRes)
  note('Activity', txRes)
  note('Bank', bankRes)

  const wallet: WalletSnapshot = { ...empty, connected: true, errors }

  if (accountRes.status === 'fulfilled') {
    const account = accountRes.value
    wallet.payoutsEnabled = Boolean(account.payouts_enabled)
    wallet.chargesEnabled = Boolean(account.charges_enabled)
    wallet.ready = Boolean(account.charges_enabled && account.details_submitted)
    const requirements = account.requirements
    wallet.needs = [...(requirements?.past_due ?? []), ...(requirements?.currently_due ?? [])].map(prettyNeed)
    wallet.needs = [...new Set(wallet.needs)]
    wallet.disabledReason = requirements?.disabled_reason ? prettyNeed(requirements.disabled_reason) : null
    wallet.schedule = describeSchedule(account.settings?.payouts?.schedule)
  }

  if (balanceRes.status === 'fulfilled') {
    const available = balanceRes.value.available[0]
    const pending = balanceRes.value.pending[0]
    wallet.currency = available?.currency ?? pending?.currency ?? 'usd'
    wallet.availableCents = balanceRes.value.available.reduce((sum, b) => sum + b.amount, 0)
    wallet.settlingCents = balanceRes.value.pending.reduce((sum, b) => sum + b.amount, 0)
  }

  if (payoutsRes.status === 'fulfilled') {
    const monthAgo = Date.now() - 30 * 86_400_000
    wallet.payouts = payoutsRes.value.data.map((p) => ({
      id: p.id,
      amountCents: p.amount,
      currency: p.currency,
      status: p.status,
      createdAt: new Date(p.created * 1000),
      arrivalDate: p.arrival_date ? new Date(p.arrival_date * 1000) : null,
      failure: p.failure_message ?? null,
    }))
    wallet.paidOut30Cents = payoutsRes.value.data
      .filter((p) => p.status === 'paid' && p.created * 1000 >= monthAgo)
      .reduce((sum, p) => sum + p.amount, 0)
    const upcoming = payoutsRes.value.data.filter((p) => p.status === 'pending' || p.status === 'in_transit')
    const next = upcoming[0]
    wallet.nextPayout = next
      ? {
          id: next.id,
          amountCents: next.amount,
          currency: next.currency,
          status: next.status,
          createdAt: new Date(next.created * 1000),
          arrivalDate: next.arrival_date ? new Date(next.arrival_date * 1000) : null,
          failure: next.failure_message ?? null,
        }
      : null
  }

  if (txRes.status === 'fulfilled') {
    const now = Date.now()
    wallet.movements = txRes.value.data.map((t) => {
      const availableOn = new Date(t.available_on * 1000)
      return {
        id: t.id,
        type: t.type,
        label: TYPE_LABELS[t.type] ?? t.type.replace(/_/g, ' '),
        grossCents: t.amount,
        feeCents: t.fee,
        netCents: t.net,
        createdAt: new Date(t.created * 1000),
        availableOn,
        settling: availableOn.getTime() > now,
      }
    })
  }

  if (bankRes.status === 'fulfilled') {
    const bank = bankRes.value.data.find((e): e is Stripe.BankAccount => e.object === 'bank_account')
    if (bank) {
      wallet.bank = { bankName: bank.bank_name ?? null, last4: bank.last4 ?? null, currency: bank.currency, status: bank.status }
    }
  }

  return wallet
}
