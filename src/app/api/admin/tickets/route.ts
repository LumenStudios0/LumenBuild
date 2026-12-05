import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'

// Open tickets for staff, Ultra first, then the oldest first within a tier.
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'tickets.manage')) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  const tickets = await db.supportTicket.findMany({
    where: { status: { not: 'CLOSED' } },
    orderBy: [{ priorityRank: 'asc' }, { createdAt: 'asc' }],
    take: 200,
    include: { user: { select: { name: true, email: true } } },
  })
  return NextResponse.json({ tickets })
}
