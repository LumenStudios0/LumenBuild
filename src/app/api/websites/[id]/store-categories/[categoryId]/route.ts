import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

const updateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  visible: z.boolean().optional(),
})

// Ownership is checked through the parent website, so a category id from another account never resolves.
async function requireOwnedCategory(userId: string, websiteId: string, categoryId: string) {
  return db.storeCategory.findFirst({ where: { id: categoryId, websiteId, website: { userId } } })
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string; categoryId: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const existing = await requireOwnedCategory(userId, params.id, params.categoryId)
  if (!existing) return NextResponse.json({ error: 'Category not found' }, { status: 404 })

  const parsed = updateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid category update' }, { status: 400 })

  const category = await db.storeCategory.update({ where: { id: existing.id }, data: parsed.data })
  return NextResponse.json({ category })
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string; categoryId: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const existing = await requireOwnedCategory(userId, params.id, params.categoryId)
  if (!existing) return NextResponse.json({ error: 'Category not found' }, { status: 404 })

  // Packages in the deleted category are kept (categoryId is set to null by the relation), so nothing is lost.
  await db.storeCategory.delete({ where: { id: existing.id } })
  return NextResponse.json({ ok: true })
}
