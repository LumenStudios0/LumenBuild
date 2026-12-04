import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

async function requireOwnedWebsite(userId: string, websiteId: string) {
  return db.website.findFirst({ where: { id: websiteId, userId } })
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await requireOwnedWebsite(userId, params.id)
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  // Cascades to versions/assets/settings/domains/store packages via the schema's onDelete: Cascade.
  await db.website.delete({ where: { id: website.id } })
  await db.systemLog.create({
    data: { userId, category: 'WEBSITE_EDIT', message: `Deleted website "${website.name}"` },
  })

  return NextResponse.json({ ok: true })
}
