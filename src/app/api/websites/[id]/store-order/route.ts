import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

const orderSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        sortOrder: z.number().int().min(0).max(10_000),
        // Only main packages move between categories. null means "More" (no category).
        categoryId: z.string().nullable().optional(),
      }),
    )
    .min(1)
    .max(500),
})

// Saves a whole new order in one go, so a drag or an arrow click is one request.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = orderSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid order' }, { status: 400 })
  const { items } = parsed.data

  const ids = items.map((item) => item.id)
  const owned = await db.storePackage.findMany({ where: { websiteId: website.id, id: { in: ids } }, select: { id: true, parentId: true } })
  if (owned.length !== new Set(ids).size) return NextResponse.json({ error: 'A package was not found' }, { status: 400 })
  const mainIds = new Set(owned.filter((p) => !p.parentId).map((p) => p.id))

  const categoryIds = [...new Set(items.map((item) => item.categoryId).filter((c): c is string => Boolean(c)))]
  if (categoryIds.length > 0) {
    const found = await db.storeCategory.count({ where: { websiteId: website.id, id: { in: categoryIds } } })
    if (found !== categoryIds.length) return NextResponse.json({ error: 'Category not found' }, { status: 400 })
  }

  const updates = items.map((item) => {
    const moves = item.categoryId !== undefined && mainIds.has(item.id)
    return db.storePackage.update({
      where: { id: item.id },
      data: {
        sortOrder: item.sortOrder,
        ...(moves ? { categoryId: item.categoryId } : {}),
      },
    })
  })
  // Options follow their main package when it changes category.
  const cascades = items
    .filter((item) => item.categoryId !== undefined && mainIds.has(item.id))
    .map((item) => db.storePackage.updateMany({ where: { parentId: item.id }, data: { categoryId: item.categoryId } }))

  await db.$transaction([...updates, ...cascades])
  return NextResponse.json({ ok: true })
}
