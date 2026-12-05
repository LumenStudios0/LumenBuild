import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'

// Downloads a ticket attachment. Only the customer who opened the ticket, or staff with tickets.manage, can fetch it.
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id
  const staff = await getStaffContext(userId)

  const file = await db.ticketAttachment.findUnique({
    where: { id: params.id },
    include: { ticket: { select: { userId: true } } },
  })
  if (!file) return NextResponse.json({ error: 'File not found' }, { status: 404 })
  if (file.ticket.userId !== userId && !hasPermission(staff, 'tickets.manage')) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
  }

  const inline = request.nextUrl.searchParams.get('inline') === '1' && file.mimeType.startsWith('image/')
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.mimeType,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${file.fileName}"`,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
