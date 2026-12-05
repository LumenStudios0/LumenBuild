import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { renderWebsiteHtml, type WebsiteDocument, type ServerInfoData } from '@/lib/site-renderer'
import { getServerStatus } from '@/lib/server-status'
import { rewritePageLinks } from '@/lib/site-pages'

// Public, unauthenticated route handler (not a React page) - this is the actual "published
// website" (spec Step 16/17). A route handler, not a page, so the raw rendered HTML is returned
// directly rather than nested inside this app's own root <html>/<body> shell: a published
// Minecraft server site shouldn't carry the builder's own chrome or styling.
//
// This is the ONLY place published site content is ever served without a session check, and it
// only ever reads websites where published = true - an unpublished project, its AI prompts,
// conversation history, and every other version stay behind the owner-only /builder routes.
export async function GET(_request: NextRequest, { params }: { params: { subdomain: string } }) {
  const website = await db.website.findFirst({
    where: { subdomain: params.subdomain, published: true },
    include: {
      currentVersion: true,
      serverInfo: true,
      storePackages: {
        where: { visible: true },
        orderBy: { sortOrder: 'asc' },
        include: { _count: { select: { purchases: true } } },
      },
      storeCategories: { orderBy: { sortOrder: 'asc' } },
      tebexIntegration: true,
    },
  })

  if (!website) {
    return new NextResponse('Not found', { status: 404 })
  }

  // Only actually fetched when the site's document has a serverStatus section AND an IP is
  // configured - no point making an outbound call a page never uses.
  const sections = Array.isArray((website.currentVersion?.content as WebsiteDocument | undefined)?.sections)
    ? (website.currentVersion!.content as WebsiteDocument).sections!
    : []
  const needsStatus = sections.some((s) => s.type === 'serverStatus')
  const serverStatus = needsStatus ? await getServerStatus(website.serverInfo?.javaIp) : undefined

  const html = renderWebsiteHtml(website.currentVersion?.content as WebsiteDocument | undefined, {
    storePackages: website.storePackages.map((pkg) => ({ ...pkg, soldCount: pkg._count.purchases })),
    storeCategories: website.storeCategories,
    storeTemplate: website.storeTemplate,
    storePayoutsReady: website.stripePayoutsReady,
    storeBuyBaseUrl: process.env.NEXTAUTH_URL ?? '',
    tebexStoreUrl: website.tebexIntegration?.storeUrl ?? null,
    serverInfo: (website.serverInfo as unknown as ServerInfoData) ?? null,
    serverStatus,
  })

  return new NextResponse(rewritePageLinks(html, params.subdomain), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Public sites change only when the owner edits/republishes - safe to cache briefly at
      // the edge/CDN, but never served stale forever.
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
    },
  })
}
