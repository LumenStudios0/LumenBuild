import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { TicketThread } from '@/app/support/ticket-thread'

export default async function CustomerTicketPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const ticket = await db.supportTicket.findFirst({
    where: { id: params.id, userId },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  })
  if (!ticket) notFound()

  return (
    <div className="settings-page">
      <p>
        <Link href="/dashboard/support">← All tickets</Link>
      </p>
      <TicketThread
        ticketId={ticket.id}
        subject={ticket.subject}
        status={ticket.status}
        isStaffView={false}
        messages={ticket.messages.map((m) => ({ id: m.id, isStaff: m.isStaff, body: m.body, createdAt: m.createdAt.toISOString() }))}
      />
    </div>
  )
}
