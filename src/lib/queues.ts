import { db } from '@/lib/db'

// Queue and ticket priority by customer plan. Ultra is served first, Free last.
export const TIER_PRIORITY: Record<string, number> = { ULTRA: 1, ULTIMATE: 2, PRO: 3, FREE: 4 }

export async function priorityRankForUser(userId: string): Promise<number> {
  const sub = await db.userSubscription.findUnique({ where: { userId }, select: { plan: { select: { tier: true } } } })
  return TIER_PRIORITY[sub?.plan.tier ?? 'FREE'] ?? 4
}

const DEFAULT_REVIEW_MINUTES = 30

/**
 * Position in the review queue and an estimated wait. Position counts pending sites ahead of this one:
 * anything in a higher tier, plus same-tier sites requested earlier. The estimate is that position times
 * the average review time over the last 7 days (30 minutes until there's enough history).
 */
export async function getReviewQueueInfo(websiteId: string) {
  const target = await db.website.findUnique({
    where: { id: websiteId },
    select: { reviewRequestedAt: true, userId: true, reviewStatus: true },
  })
  if (!target || target.reviewStatus !== 'PENDING' || !target.reviewRequestedAt) {
    return { position: null as number | null, etaMinutes: null as number | null }
  }
  const myRank = await priorityRankForUser(target.userId)

  const pending = await db.website.findMany({
    where: { reviewStatus: 'PENDING' },
    select: { id: true, reviewRequestedAt: true, userId: true },
  })
  const ranks = new Map<string, number>()
  for (const w of pending) ranks.set(w.userId, 0)
  for (const userId of ranks.keys()) ranks.set(userId, await priorityRankForUser(userId))

  const ahead = pending.filter((w) => {
    if (w.id === websiteId) return false
    const rank = ranks.get(w.userId) ?? 4
    if (rank !== myRank) return rank < myRank
    return (w.reviewRequestedAt ?? new Date(0)) < target.reviewRequestedAt!
  }).length
  const position = ahead + 1

  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const recent = await db.website.findMany({
    where: { reviewedAt: { gte: since }, reviewRequestedAt: { not: null } },
    select: { reviewRequestedAt: true, reviewedAt: true },
  })
  const durations = recent
    .filter((w) => w.reviewedAt && w.reviewRequestedAt)
    .map((w) => (w.reviewedAt!.getTime() - w.reviewRequestedAt!.getTime()) / 60000)
  const avg = durations.length >= 3 ? durations.reduce((a, b) => a + b, 0) / durations.length : DEFAULT_REVIEW_MINUTES

  return { position, etaMinutes: Math.max(5, Math.round(position * avg)) }
}
