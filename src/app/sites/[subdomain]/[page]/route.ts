import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { storedPages, rewritePageLinks } from '@/lib/site-pages'
import { sanitizeSiteHtml } from '@/lib/html-sanitize'

// Serves one page of a multi-page published site. Public, like the home page route.
export async function GET(_request: NextRequest, { params }: { params: { subdomain: string; page: string } }) {
  const website = await db.website.findFirst({
    where: { subdomain: params.subdomain, published: true },
    include: { currentVersion: true },
  })
  if (!website) return new NextResponse('Not found', { status: 404 })

  const page = storedPages(website.currentVersion?.content).find((p) => p.slug === params.page)
  if (!page) return new NextResponse('Not found', { status: 404 })

  return new NextResponse(rewritePageLinks(sanitizeSiteHtml(page.html), params.subdomain), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
    },
  })
}
