import { db } from '@/lib/db'

/**
 * Reverts a customer to the Free plan once their trial has run out. Runs whenever their subscription is
 * read (subscription page, redemption), so no background job is needed.
 */
export async function expireTrialIfNeeded(userId: string): Promise<void> {
  const sub = await db.userSubscription.findUnique({ where: { userId }, select: { trialEndsAt: true } })
  if (!sub?.trialEndsAt || sub.trialEndsAt.getTime() > Date.now()) return
  const free = await db.subscriptionPlan.findUnique({ where: { tier: 'FREE' }, select: { id: true } })
  if (!free) return
  await db.userSubscription.update({ where: { userId }, data: { planId: free.id, trialEndsAt: null } })
}

export async function grantTrial(userId: string, planId: string, days: number): Promise<Date> {
  const endsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  await db.userSubscription.upsert({
    where: { userId },
    create: { userId, planId, trialEndsAt: endsAt, status: 'ACTIVE' },
    update: { planId, trialEndsAt: endsAt, status: 'ACTIVE' },
  })
  return endsAt
}
