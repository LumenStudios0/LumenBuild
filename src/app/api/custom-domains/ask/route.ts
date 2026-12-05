import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { normalizeDomain } from '@/lib/custom-domains'

// Caddy's on_demand_tls "ask" check (see deploy/lumenbuild.caddy.snippet): before Caddy requests a
// certificate for a hostname that has no static site block, it calls this URL with ?domain=. Any
// response other than 200 tells Caddy to refuse. This is the only thing standing between "a store
// owner verified they control this domain" and "anyone could point any domain at our IP and get us
// to mint them a certificate" - it must stay this strict.
export async function GET(request: NextRequest) {
  const domain = new URL(request.url).searchParams.get('domain')
  if (!domain) return new NextResponse('missing domain', { status: 400 })

  const exists = await db.customDomain.findFirst({ where: { domain: normalizeDomain(domain), verified: true } })
  return exists ? new NextResponse('ok') : new NextResponse('denied', { status: 403 })
}
