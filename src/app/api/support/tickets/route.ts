import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { priorityRankForUser } from '@/lib/queues'
import { checkAttachment, MAX_ATTACHMENTS_PER_SUBMIT, safeFileName, TICKET_CATEGORIES } from '@/lib/ticket-attachments'

const createSchema = z.object({
  subject: z.string().trim().min(3).max(120),
  body: z.string().trim().min(5).max(4000),
  category: z.enum(TICKET_CATEGORIES).default('GENERAL'),
})

// A customer's own tickets.
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const tickets = await db.supportTicket.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 100 })
  return NextResponse.json({ tickets })
}

// Opens a ticket with optional files (screenshots, project archives). Accepts multipart form data.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: 'Could not read the ticket' }, { status: 400 })

  const parsed = createSchema.safeParse({
    subject: form.get('subject'),
    body: form.get('body'),
    category: form.get('category') || 'GENERAL',
  })
  if (!parsed.success) return NextResponse.json({ error: 'Add a subject (3+ characters) and a message' }, { status: 400 })

  const files = form.getAll('files').filter((f): f is File => f instanceof File && f.size > 0)
  if (files.length > MAX_ATTACHMENTS_PER_SUBMIT) {
    return NextResponse.json({ error: `You can attach up to ${MAX_ATTACHMENTS_PER_SUBMIT} files` }, { status: 400 })
  }
  for (const f of files) {
    const check = checkAttachment(f)
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 })
  }

  const ticket = await db.supportTicket.create({
    data: {
      userId,
      subject: parsed.data.subject,
      category: parsed.data.category,
      priorityRank: await priorityRankForUser(userId),
      messages: { create: { authorId: userId, isStaff: false, body: parsed.data.body } },
    },
    include: { messages: { select: { id: true } } },
  })

  const messageId = ticket.messages[0]?.id
  for (const f of files) {
    const check = checkAttachment(f)
    if (!check.ok) continue
    await db.ticketAttachment.create({
      data: {
        ticketId: ticket.id,
        messageId,
        uploaderId: userId,
        fileName: safeFileName(f.name),
        mimeType: check.mimeType,
        sizeBytes: f.size,
        data: Buffer.from(await f.arrayBuffer()),
      },
    })
  }

  return NextResponse.json({ ticket })
}
