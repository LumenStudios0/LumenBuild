import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'

// A ticket and its messages. Visible to the customer who opened it and to staff with tickets.manage.
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id
  const staff = await getStaffContext(userId)

  const ticket = await db.supportTicket.findUnique({
    where: { id: params.id },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  })
  if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  if (ticket.userId !== userId && !hasPermission(staff, 'tickets.manage')) {
    return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  }
  return NextResponse.json({ ticket })
}

const statusSchema = z.object({ status: z.enum(['OPEN', 'CLOSED']) })

// Closing or reopening. The customer can close and reopen their own; staff can do the same to any.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id
  const staff = await getStaffContext(userId)

  const ticket = await db.supportTicket.findUnique({ where: { id: params.id }, select: { id: true, userId: true } })
  if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  if (ticket.userId !== userId && !hasPermission(staff, 'tickets.manage')) {
    return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  }

  const parsed = statusSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
  await db.supportTicket.update({ where: { id: ticket.id }, data: { status: parsed.data.status } })
  return NextResponse.json({ ok: true })
}
