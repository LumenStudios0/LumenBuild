import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

const updateSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  description: z.string().max(500).optional().nullable(),
  priceCents: z.number().int().min(0).max(100_000_00).optional(),
  category: z.string().max(40).optional().nullable(),
  featured: z.boolean().optional(),
  visible: z.boolean().optional(),
})

// Ownership is checked through the parent website, not the package id alone - a package id
// guessed or enumerated by another user never resolves without also owning the website it
// belongs to (spec Step 2: no cross-account access via a changed URL/id).
async function requireOwnedPackage(userId: string, websiteId: string, packageId: string) {
  return db.storePackage.findFirst({ where: { id: packageId, websiteId, website: { userId } } })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; packageId: string } },
) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const existing = await requireOwnedPackage(userId, params.id, params.packageId)
  if (!existing) return NextResponse.json({ error: 'Package not found' }, { status: 404 })

  const parsed = updateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid package update' }, { status: 400 })

  const pkg = await db.storePackage.update({ where: { id: existing.id }, data: parsed.data })
  return NextResponse.json({ package: pkg })
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string; packageId: string } },
) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const existing = await requireOwnedPackage(userId, params.id, params.packageId)
  if (!existing) return NextResponse.json({ error: 'Package not found' }, { status: 404 })

  await db.storePackage.delete({ where: { id: existing.id } })
  return NextResponse.json({ ok: true })
}
