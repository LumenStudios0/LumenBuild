import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { checkPriceOrder, packageFields } from '@/lib/store-package-fields'

const createSchema = packageFields.extend({
  // Optional: the category to put it in. Omit it to use the first category; null puts it under "More".
  categoryId: z.string().optional().nullable(),
  // Optional: set this to make the package a subpackage (option) of an existing main package.
  parentId: z.string().optional().nullable(),
})

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Invalid package'
    return NextResponse.json({ error: message === 'Required' ? 'A name and price are required' : message }, { status: 400 })
  }
  const priceError = checkPriceOrder(parsed.data.priceCents, parsed.data.compareAtCents)
  if (priceError) return NextResponse.json({ error: priceError }, { status: 400 })

  let categoryId: string | null = null
  let parentId: string | null = null

  if (parsed.data.parentId) {
    const parent = await db.storePackage.findFirst({
      where: { id: parsed.data.parentId, websiteId: website.id },
      select: { id: true, parentId: true, categoryId: true },
    })
    if (!parent) return NextResponse.json({ error: 'Main package not found' }, { status: 400 })
    if (parent.parentId) return NextResponse.json({ error: 'An option cannot have its own options' }, { status: 400 })
    parentId = parent.id
    categoryId = parent.categoryId // an option always lives in its parent's category
  } else if (parsed.data.categoryId) {
    const category = await db.storeCategory.findFirst({ where: { id: parsed.data.categoryId, websiteId: website.id } })
    if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 400 })
    categoryId = category.id
  } else if (parsed.data.categoryId === undefined) {
    // No category given at all (for example from the API): use the first category.
    const first = await db.storeCategory.findFirst({ where: { websiteId: website.id }, orderBy: { sortOrder: 'asc' } })
    categoryId = first?.id ?? null
  }
  // An explicit null means "More" (no category), which is what the editor sends for that section.

  const count = await db.storePackage.count({ where: { websiteId: website.id, categoryId, parentId } })
  const pkg = await db.storePackage.create({
    data: {
      websiteId: website.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      priceCents: parsed.data.priceCents,
      compareAtCents: parsed.data.compareAtCents ?? null,
      badge: parsed.data.badge || null,
      imageUrl: parsed.data.imageUrl || null,
      featured: parsed.data.featured ?? false,
      visible: parsed.data.visible ?? true,
      globalLimit: parsed.data.globalLimit ?? null,
      deliveryCommands: parsed.data.deliveryCommands ?? [],
      categoryId,
      parentId,
      sortOrder: count,
    },
  })

  return NextResponse.json({ package: pkg })
}
