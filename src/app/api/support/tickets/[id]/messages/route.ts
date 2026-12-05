import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'

const bodySchema = z.object({ body: z.string().trim().min(1).max(4000) })

// Replies. Staff replies move the ticket to "waiting for the customer"; a customer reply moves it back
// to "waiting for staff" and reopens it if it was closed.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id
  const staff = await getStaffContext(userId)
  const isStaffReply = hasPermission(staff, 'tickets.manage')

  const ticket = await db.supportTicket.findUnique({ where: { id: params.id }, select: { id: true, userId: true, status: true } })
  if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  if (ticket.userId !== userId && !isStaffReply) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Write a message first' }, { status: 400 })

  // A customer replying to their own ticket is not staff, even if they hold a staff role.
  const asStaff = isStaffReply && ticket.userId !== userId
  await db.ticketMessage.create({ data: { ticketId: ticket.id, authorId: userId, isStaff: asStaff, body: parsed.data.body } })
  await db.supportTicket.update({
    where: { id: ticket.id },
    data: { status: asStaff ? 'WAITING_USER' : 'WAITING_STAFF' },
  })
  return NextResponse.json({ ok: true })
}
