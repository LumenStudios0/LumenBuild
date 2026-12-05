import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'
import { checkAttachment, MAX_ATTACHMENTS_PER_SUBMIT, safeFileName } from '@/lib/ticket-attachments'

const bodySchema = z.object({ body: z.string().trim().max(4000) })

// Replies, with optional files. Staff replies move the ticket to "waiting for the customer"; a customer
// reply moves it back to "waiting for staff" and reopens it if it was closed.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id
  const staff = await getStaffContext(userId)
  const isStaffCapable = hasPermission(staff, 'tickets.manage')

  const ticket = await db.supportTicket.findUnique({ where: { id: params.id }, select: { id: true, userId: true } })
  if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })
  if (ticket.userId !== userId && !isStaffCapable) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 })

  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: 'Could not read the reply' }, { status: 400 })
  const parsed = bodySchema.safeParse({ body: form.get('body') ?? '' })
  if (!parsed.success) return NextResponse.json({ error: 'Reply is too long' }, { status: 400 })

  const files = form.getAll('files').filter((f): f is File => f instanceof File && f.size > 0)
  if (files.length > MAX_ATTACHMENTS_PER_SUBMIT) {
    return NextResponse.json({ error: `You can attach up to ${MAX_ATTACHMENTS_PER_SUBMIT} files` }, { status: 400 })
  }
  for (const f of files) {
    const check = checkAttachment(f)
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 })
  }
  if (!parsed.data.body && files.length === 0) return NextResponse.json({ error: 'Write a message or attach a file' }, { status: 400 })

  // A customer replying to their own ticket is not staff, even if they hold a staff role.
  const asStaff = isStaffCapable && ticket.userId !== userId
  const message = await db.ticketMessage.create({
    data: { ticketId: ticket.id, authorId: userId, isStaff: asStaff, body: parsed.data.body },
  })
  for (const f of files) {
    const check = checkAttachment(f)
    if (!check.ok) continue
    await db.ticketAttachment.create({
      data: {
        ticketId: ticket.id,
        messageId: message.id,
        uploaderId: userId,
        fileName: safeFileName(f.name),
        mimeType: check.mimeType,
        sizeBytes: f.size,
        data: Buffer.from(await f.arrayBuffer()),
      },
    })
  }
  await db.supportTicket.update({
    where: { id: ticket.id },
    data: { status: asStaff ? 'WAITING_USER' : 'WAITING_STAFF' },
  })
  return NextResponse.json({ ok: true })
}
