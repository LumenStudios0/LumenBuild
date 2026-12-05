import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { priorityRankForUser } from '@/lib/queues'

const createSchema = z.object({
  subject: z.string().trim().min(3).max(120),
  body: z.string().trim().min(5).max(4000),
})

// A customer's own tickets.
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const tickets = await db.supportTicket.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 100 })
  return NextResponse.json({ tickets })
}

// Opens a ticket. Its queue priority follows the customer's plan.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Add a subject (3+ characters) and a message' }, { status: 400 })

  const ticket = await db.supportTicket.create({
    data: {
      userId,
      subject: parsed.data.subject,
      priorityRank: await priorityRankForUser(userId),
      messages: { create: { authorId: userId, isStaff: false, body: parsed.data.body } },
    },
  })
  return NextResponse.json({ ticket })
}
