import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'
import { getReviewQueueInfo, priorityRankForUser } from '@/lib/queues'

// The review queue, ordered by customer priority (Ultra first) and then by request time.
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'reviews.review')) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  const pending = await db.website.findMany({
    where: { reviewStatus: 'PENDING' },
    orderBy: { reviewRequestedAt: 'asc' },
    include: { user: { select: { name: true, email: true } } },
  })

  const rows = []
  for (const w of pending) {
    const rank = await priorityRankForUser(w.userId)
    rows.push({
      id: w.id,
      name: w.name,
      subdomain: w.subdomain,
      owner: w.user.name ?? w.user.email ?? 'Unknown',
      requestedAt: w.reviewRequestedAt,
      priorityRank: rank,
    })
  }
  rows.sort((a, b) => a.priorityRank - b.priorityRank || new Date(a.requestedAt!).getTime() - new Date(b.requestedAt!).getTime())

  const queue = []
  for (const row of rows) {
    const info = await getReviewQueueInfo(row.id)
    queue.push({ ...row, position: info.position, etaMinutes: info.etaMinutes })
  }
  return NextResponse.json({ queue })
}
