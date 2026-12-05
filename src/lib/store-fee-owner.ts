import { db } from '@/lib/db'
import { feeBpsForTier } from '@/lib/store-fees'

// The store fee rate for a website's owner, from the plan they are on right now.
// A trial that has run out counts as Free (the trial is reverted lazily by expireTrialIfNeeded).
export async function ownerFeeBps(userId: string, now = new Date()): Promise<number> {
  const sub = await db.userSubscription.findUnique({
    where: { userId },
    select: { trialEndsAt: true, plan: { select: { tier: true } } },
  })
  if (!sub) return feeBpsForTier('FREE')
  if (sub.trialEndsAt && sub.trialEndsAt.getTime() <= now.getTime()) return feeBpsForTier('FREE')
  return feeBpsForTier(sub.plan.tier)
}
