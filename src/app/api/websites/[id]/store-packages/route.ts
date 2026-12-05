import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().max(500).optional().nullable(),
  priceCents: z.number().int().min(0).max(100_000_00),
  imageUrl: z.string().max(500).optional().nullable(),
  featured: z.boolean().optional(),
  // Optional: the category to put it in. If omitted, the package goes into the first category,
  // like Tebex does - a new package is connected to the shop automatically.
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
  if (!parsed.success) return NextResponse.json({ error: 'Invalid package - a name and price are required' }, { status: 400 })

  let categoryId: string | null = null
  let parentId: string | null = null

  if (parsed.data.parentId) {
    const parent = await db.storePackage.findFirst({
      where: { id: parsed.data.parentId, websiteId: website.id },
      select: { id: true, parentId: true, categoryId: true },
    })
    if (!parent) return NextResponse.json({ error: 'Main package not found' }, { status: 400 })
    if (parent.parentId) return NextResponse.json({ error: 'A subpackage cannot have its own subpackages' }, { status: 400 })
    parentId = parent.id
    categoryId = parent.categoryId // a subpackage always lives in its parent's category
  } else if (parsed.data.categoryId) {
    const category = await db.storeCategory.findFirst({ where: { id: parsed.data.categoryId, websiteId: website.id } })
    if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 400 })
    categoryId = category.id
  } else {
    const first = await db.storeCategory.findFirst({ where: { websiteId: website.id }, orderBy: { sortOrder: 'asc' } })
    if (first) {
      categoryId = first.id
    } else {
      const created = await db.storeCategory.create({ data: { websiteId: website.id, name: 'General', sortOrder: 0 } })
      categoryId = created.id
    }
  }

  const count = await db.storePackage.count({ where: { websiteId: website.id, categoryId, parentId } })
  const pkg = await db.storePackage.create({
    data: {
      websiteId: website.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      priceCents: parsed.data.priceCents,
      imageUrl: parsed.data.imageUrl || null,
      featured: parsed.data.featured ?? false,
      categoryId,
      parentId,
      sortOrder: count,
    },
  })

  return NextResponse.json({ package: pkg })
}
