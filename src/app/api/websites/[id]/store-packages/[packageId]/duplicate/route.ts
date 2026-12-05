import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

// Copies a package with its options. The copy starts hidden, so nothing goes on sale by accident.
export async function POST(_request: NextRequest, { params }: { params: { id: string; packageId: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const source = await db.storePackage.findFirst({
    where: { id: params.packageId, websiteId: params.id, website: { userId } },
    include: { subPackages: { orderBy: { sortOrder: 'asc' } } },
  })
  if (!source) return NextResponse.json({ error: 'Package not found' }, { status: 404 })

  const copyName = (name: string) => `${name.slice(0, 52)} (copy)`
  type Copyable = {
    description: string | null
    priceCents: number
    compareAtCents: number | null
    badge: string | null
    imageUrl: string | null
    featured: boolean
    deliveryCommands: unknown
  }
  const fields = (pkg: Copyable) => ({
    description: pkg.description,
    priceCents: pkg.priceCents,
    compareAtCents: pkg.compareAtCents,
    badge: pkg.badge,
    imageUrl: pkg.imageUrl,
    featured: pkg.featured,
    deliveryCommands: (pkg.deliveryCommands as string[] | null) ?? [],
  })

  // A copy of an option is placed under the same main package, at the end.
  const siblings = await db.storePackage.count({
    where: { websiteId: params.id, categoryId: source.categoryId, parentId: source.parentId },
  })

  const copy = await db.storePackage.create({
    data: {
      websiteId: params.id,
      name: copyName(source.name),
      visible: false,
      categoryId: source.categoryId,
      parentId: source.parentId,
      sortOrder: siblings,
      ...fields(source),
      subPackages: {
        create: source.subPackages.map((sub, i) => ({
          websiteId: params.id,
          name: sub.name,
          visible: sub.visible,
          categoryId: source.categoryId,
          sortOrder: i,
          ...fields(sub),
        })),
      },
    },
  })
  return NextResponse.json({ package: copy })
}
