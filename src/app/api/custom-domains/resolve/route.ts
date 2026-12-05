import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { normalizeDomain } from '@/lib/custom-domains'

// Called by middleware.ts for a request whose Host header isn't one of our own domains, to find
// which published site (by subdomain) that custom domain serves. Only a verified domain on a
// published site resolves to anything; everything else falls through to a normal 404.
export async function GET(request: NextRequest) {
  const host = new URL(request.url).searchParams.get('host')
  if (!host) return NextResponse.json({ error: 'host required' }, { status: 400 })

  const custom = await db.customDomain.findUnique({
    where: { domain: normalizeDomain(host) },
    select: { verified: true, website: { select: { subdomain: true, published: true } } },
  })
  if (!custom?.verified || !custom.website.published) {
    return NextResponse.json({ error: 'not found' }, { status: 404 })
  }
  return NextResponse.json({ subdomain: custom.website.subdomain })
}
