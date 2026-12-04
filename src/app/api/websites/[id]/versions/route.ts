import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

// Spec Step 25: "Users should be able to view previous versions." Every AI generate/edit call
// already creates an immutable WebsiteVersion row (see the generate route) - this just lists them.
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true, currentVersionId: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const versions = await db.websiteVersion.findMany({
    where: { websiteId: website.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, label: true, prompt: true, createdBy: true, createdAt: true },
  })

  return NextResponse.json({ versions, currentVersionId: website.currentVersionId })
}
