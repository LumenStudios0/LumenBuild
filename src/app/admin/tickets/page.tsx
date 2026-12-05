import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'
import { priorityRankForUser } from '@/lib/queues'

const TIER_NAMES = ['', 'Ultra', 'Ultimate', 'Pro', 'Free']

export default async function StaffTicketsPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'tickets.manage')) redirect('/admin')

  const tickets = await db.supportTicket.findMany({
    where: { status: { not: 'CLOSED' } },
    orderBy: [{ priorityRank: 'asc' }, { createdAt: 'asc' }],
    take: 200,
    include: { user: { select: { name: true, email: true } } },
  })

  return (
    <div className="settings-page admin-page">
      <BackButton fallback="/admin" />
      <h1>Support tickets</h1>
      <p className="settings-section-hint">Open tickets, Ultra first, then the oldest first within a tier.</p>
      <section className="settings-section">
        {tickets.length === 0 && <p className="settings-section-hint">No open tickets.</p>}
        {tickets.map((t) => (
          <p key={t.id}>
            <Link href={`/admin/tickets/${t.id}`}>{t.subject}</Link> · {t.user.name ?? t.user.email ?? 'Unknown'} ·{' '}
            {TIER_NAMES[t.priorityRank] ?? 'Free'} ·{' '}
            <span className="store-editor-tag">{t.status.replace('_', ' ').toLowerCase()}</span>
          </p>
        ))}
      </section>
    </div>
  )
}
