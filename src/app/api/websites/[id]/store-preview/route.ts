import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { renderWebsiteHtml, type WebsiteDocument, type StorePackageData, type StoreCategoryData } from '@/lib/site-renderer'

// The owner's live preview of the shop inside the editor. It uses the same renderer as the public
// site, so what you see here is what buyers see. Unpublished shops are fine here (owner only).
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return new NextResponse('Not signed in', { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    include: {
      storeCategories: { orderBy: { sortOrder: 'asc' } },
      storePackages: {
        orderBy: { sortOrder: 'asc' },
        include: { _count: { select: { purchases: true } } },
      },
    },
  })
  if (!website) return new NextResponse('Not found', { status: 404 })

  const storePackages: StorePackageData[] = website.storePackages.map((pkg) => ({
    id: pkg.id,
    name: pkg.name,
    description: pkg.description,
    priceCents: pkg.priceCents,
    compareAtCents: pkg.compareAtCents,
    badge: pkg.badge,
    imageUrl: pkg.imageUrl,
    featured: pkg.featured,
    visible: pkg.visible,
    categoryId: pkg.categoryId,
    parentId: pkg.parentId,
    globalLimit: pkg.globalLimit,
    soldCount: pkg._count.purchases,
  }))
  const storeCategories: StoreCategoryData[] = website.storeCategories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    visible: cat.visible,
  }))

  // Only the shop section is previewed; the rest of the site is not part of the store.
  const doc = { sections: [{ type: 'store', props: { heading: 'Shop' } }] } as WebsiteDocument
  const html = renderWebsiteHtml(doc, {
    storePackages,
    storeCategories,
    storeTemplate: website.storeTemplate,
    storePayoutsReady: website.stripePayoutsReady,
    storeBuyBaseUrl: '',
    previewMode: true,
  })

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "frame-ancestors 'self'",
    },
  })
}
