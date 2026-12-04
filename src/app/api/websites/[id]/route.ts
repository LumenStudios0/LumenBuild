import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

async function requireOwnedWebsite(userId: string, websiteId: string) {
  return db.website.findFirst({ where: { id: websiteId, userId } })
}

const updateSchema = z.object({ name: z.string().min(1).max(60) })

// Spec Step 4's website actions list includes "Rename" - this only ever changes the display
// name, never the subdomain a published site is already live at, so renaming can't break an
// existing published URL.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await requireOwnedWebsite(userId, params.id)
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = updateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'A name is required' }, { status: 400 })

  const updated = await db.website.update({ where: { id: website.id }, data: { name: parsed.data.name } })
  return NextResponse.json({ website: updated })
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
