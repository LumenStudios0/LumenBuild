import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { db } from '@/lib/db'
import { getStripe } from '@/lib/billing'
import { DEFAULT_STORE_FEE_BPS, platformFeeFor, stripeFeeEstimateFor } from '@/lib/store-fees'

// Stripe calls this endpoint. The signature check makes sure the request really came from Stripe.
// Only this route changes a user's paid plan after checkout, so nothing the browser sends can
// upgrade an account.
export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  const signature = request.headers.get('stripe-signature')
  if (!secret || !signature) return NextResponse.json({ error: 'Missing webhook config' }, { status: 400 })

  const payload = await request.text()
  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(payload, signature, secret)
  } catch {
    return NextResponse.json({ error: 'Bad signature' }, { status: 400 })
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session
      await recordStorePurchase(session)
      await handleCheckoutCompleted(session)
    } else if (event.type === 'customer.subscription.deleted') {
      await handleSubscriptionEnded(event.data.object as Stripe.Subscription)
    }
  } catch (err) {
    console.error('[billing] webhook handler failed', event.type, err)
    return NextResponse.json({ error: 'Handler failed' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}

// A completed one-time store purchase. Idempotent: Stripe may send the same event twice.
async function recordStorePurchase(checkout: Stripe.Checkout.Session) {
  if (checkout.mode !== 'payment' || checkout.payment_status !== 'paid') return
  const packageId = checkout.metadata?.packageId
  if (!packageId) return
  const pkg = await db.storePackage.findUnique({
    where: { id: packageId },
    select: { id: true, websiteId: true, deliveryCommands: true },
  })
  if (!pkg) return
  // The fee the checkout was created with. Falls back to the Free rate if the metadata is missing.
  const amountCents = checkout.amount_total ?? 0
  const storedFee = Number(checkout.metadata?.platformFeeCents)
  const platformFeeCents = Number.isInteger(storedFee) && storedFee >= 0 ? storedFee : platformFeeFor(amountCents, DEFAULT_STORE_FEE_BPS)
  const storedStripeFee = Number(checkout.metadata?.stripeFeeCents)
  const stripeFeeCents = Number.isInteger(storedStripeFee) && storedStripeFee >= 0 ? storedStripeFee : stripeFeeEstimateFor(amountCents)
  const purchase = await db.storePurchase.upsert({
    where: { stripeSessionId: checkout.id },
    create: {
      websiteId: pkg.websiteId,
      packageId: pkg.id,
      stripeSessionId: checkout.id,
      amountCents,
      platformFeeCents,
      stripeFeeCents,
    },
    update: {},
  })

  // Queue the commands for the LumenBuild plugin. The buyer's name was checked when checkout started.
  const commands = Array.isArray(pkg.deliveryCommands) ? (pkg.deliveryCommands as string[]) : []
  const minecraftName = checkout.metadata?.minecraftName
  if (commands.length > 0 && minecraftName) {
    await db.storeDelivery.upsert({
      where: { purchaseId: purchase.id },
      create: { websiteId: pkg.websiteId, purchaseId: purchase.id, minecraftName, commands },
      update: {},
    })
  }
}

async function handleCheckoutCompleted(checkout: Stripe.Checkout.Session) {
  if (checkout.mode !== 'subscription') return
  if (checkout.payment_status !== 'paid' && checkout.payment_status !== 'no_payment_required') return

  const userId = checkout.metadata?.userId ?? checkout.client_reference_id
  const tier = checkout.metadata?.tier as 'PRO' | 'ULTIMATE' | 'ULTRA' | undefined
  const period = checkout.metadata?.period
  if (!userId || !tier) return

  const plan = await db.subscriptionPlan.findUnique({ where: { tier } })
  if (!plan) throw new Error(`No SubscriptionPlan row for tier ${tier}`)

  const months = period === 'quarterly' ? 3 : 1
  const renewsAt = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000)
  const stripeSubscriptionId = typeof checkout.subscription === 'string' ? checkout.subscription : checkout.subscription?.id
  const stripeCustomerId = typeof checkout.customer === 'string' ? checkout.customer : checkout.customer?.id

  await db.$transaction([
    db.userSubscription.upsert({
      where: { userId },
      create: {
        userId,
        planId: plan.id,
        status: 'ACTIVE',
        renewsAt,
        trialEndsAt: null,
        stripeCustomerId,
        stripeSubscriptionId,
      },
      update: {
        planId: plan.id,
        status: 'ACTIVE',
        renewsAt,
        trialEndsAt: null,
        cancelAtPeriodEnd: false,
        stripeCustomerId,
        stripeSubscriptionId,
      },
    }),
    // A plan change starts a fresh credit period at the new plan's allowance.
    db.aiCreditBalance.upsert({
      where: { userId },
      create: {
        userId,
        monthlyAllowance: plan.monthlyCredits,
        refillIntervalHours: plan.tokenRefillHours,
        creditsUsed: 0,
        periodStart: new Date(),
        periodEnd: new Date(Date.now() + plan.tokenRefillHours * 60 * 60 * 1000),
      },
      update: {
        monthlyAllowance: plan.monthlyCredits,
        refillIntervalHours: plan.tokenRefillHours,
        creditsUsed: 0,
        periodStart: new Date(),
        periodEnd: new Date(Date.now() + plan.tokenRefillHours * 60 * 60 * 1000),
      },
    }),
    db.systemLog.create({
      data: {
        userId,
        category: 'SUBSCRIPTION_CHANGE',
        message: `Subscribed to ${plan.name} (${period ?? 'monthly'}) via Stripe`,
        metadata: { planId: plan.id, stripeSubscriptionId, stripeCustomerId },
      },
    }),
  ])
}

async function handleSubscriptionEnded(subscription: Stripe.Subscription) {
  const userId = subscription.metadata?.userId
  if (!userId) return
  const current = await db.userSubscription.findUnique({ where: { userId }, select: { stripeSubscriptionId: true } })
  if (current?.stripeSubscriptionId !== subscription.id) return

  const free = await db.subscriptionPlan.findUnique({ where: { tier: 'FREE' } })
  if (!free) throw new Error('No SubscriptionPlan row for tier FREE')

  await db.$transaction([
    db.userSubscription.update({
      where: { userId },
      data: { planId: free.id, status: 'CANCELED', trialEndsAt: null, renewsAt: null, cancelAtPeriodEnd: false },
    }),
    db.aiCreditBalance.upsert({
      where: { userId },
      create: {
        userId,
        monthlyAllowance: free.monthlyCredits,
        refillIntervalHours: free.tokenRefillHours,
        creditsUsed: 0,
        periodStart: new Date(),
        periodEnd: new Date(Date.now() + free.tokenRefillHours * 60 * 60 * 1000),
      },
      update: {
        monthlyAllowance: free.monthlyCredits,
        refillIntervalHours: free.tokenRefillHours,
        creditsUsed: 0,
        periodStart: new Date(),
        periodEnd: new Date(Date.now() + free.tokenRefillHours * 60 * 60 * 1000),
      },
    }),
    db.systemLog.create({
      data: {
        userId,
        category: 'SUBSCRIPTION_CHANGE',
        message: 'Subscription ended in Stripe; account moved to Free',
        metadata: { stripeSubscriptionId: subscription.id },
      },
    }),
  ])
}
