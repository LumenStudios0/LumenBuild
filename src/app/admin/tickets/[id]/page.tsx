import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'
import { TicketThread } from '@/app/support/ticket-thread'

export default async function StaffTicketPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'tickets.manage')) redirect('/admin')

  const ticket = await db.supportTicket.findUnique({
    where: { id: params.id },
    include: { messages: { orderBy: { createdAt: 'asc' } }, user: { select: { name: true, email: true } } },
  })
  if (!ticket) notFound()

  return (
    <div className="settings-page admin-page">
      <p>
        <Link href="/admin/tickets">← All tickets</Link>
      </p>
      <p className="settings-section-hint">
        From {ticket.user.name ?? '—'} ({ticket.user.email ?? '—'})
      </p>
      <TicketThread
        ticketId={ticket.id}
        subject={ticket.subject}
        status={ticket.status}
        isStaffView
        messages={ticket.messages.map((m) => ({ id: m.id, isStaff: m.isStaff, body: m.body, createdAt: m.createdAt.toISOString() }))}
      />
    </div>
  )
}
