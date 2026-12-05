import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'
import { getReviewQueueInfo, priorityRankForUser } from '@/lib/queues'
import { ReviewQueue } from './review-queue'

const TIER_NAMES = ['', 'Ultra', 'Ultimate', 'Pro', 'Free']

export default async function ReviewsPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'reviews.review')) redirect('/admin')

  const pending = await db.website.findMany({
    where: { reviewStatus: 'PENDING' },
    orderBy: { reviewRequestedAt: 'asc' },
    include: { user: { select: { name: true, email: true } } },
  })
  const rows = []
  for (const w of pending) {
    const rank = await priorityRankForUser(w.userId)
    const info = await getReviewQueueInfo(w.id)
    rows.push({
      id: w.id,
      name: w.name,
      subdomain: w.subdomain,
      owner: w.user.name ?? w.user.email ?? 'Unknown',
      tier: TIER_NAMES[rank] ?? 'Free',
      requestedAt: w.reviewRequestedAt?.toISOString() ?? '',
      rank,
      position: info.position,
      etaMinutes: info.etaMinutes,
    })
  }
  rows.sort((a, b) => a.rank - b.rank || a.requestedAt.localeCompare(b.requestedAt))

  return (
    <div className="settings-page admin-page">
      <BackButton fallback="/admin" />
      <h1>Site review queue</h1>
      <p className="settings-section-hint">
        Ultra is reviewed first, then Ultimate, Pro and Free. Within a tier, the oldest request goes first.
      </p>
      <ReviewQueue rows={rows} />
    </div>
  )
}
