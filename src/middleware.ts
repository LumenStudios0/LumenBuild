import { getToken } from 'next-auth/jwt'
import { NextRequest, NextResponse } from 'next/server'

// Server-side route protection (spec section 19: "use server-side role checks"). This runs before
// any page or API route under the matched paths, so a disabled client-side check can't bypass it.
const PROTECTED_PREFIXES = ['/dashboard', '/admin', '/account', '/builder']

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

// Hosts that are this app itself, never a store owner's custom domain.
function isOwnHost(hostname: string): boolean {
  const primary = (process.env.NEXTAUTH_URL ? new URL(process.env.NEXTAUTH_URL).hostname : 'lumenbuild.net').toLowerCase()
  return hostname === primary || hostname === `www.${primary}` || hostname === 'localhost' || hostname.endsWith('.lumenwebsite.com')
}

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const hostname = (request.headers.get('host') ?? '').split(':')[0].toLowerCase()

  // A request for a custom domain a store owner has pointed at us (see src/lib/custom-domains.ts
  // and src/app/api/custom-domains/resolve). Every other published-site URL is already an
  // absolute /sites/<subdomain>/... path (src/lib/site-pages.ts), which resolves the same on any
  // host without help - only the bare home page "/" needs a rewrite here.
  if (pathname === '/' && hostname && !isOwnHost(hostname)) {
    const lookup = await fetch(new URL(`/api/custom-domains/resolve?host=${encodeURIComponent(hostname)}`, request.url)).catch(
      () => null,
    )
    if (lookup?.ok) {
      const data = (await lookup.json().catch(() => null)) as { subdomain?: string } | null
      if (data?.subdomain) {
        const url = request.nextUrl.clone()
        url.pathname = `/sites/${data.subdomain}`
        return NextResponse.rewrite(url)
      }
    }
    // Not a connected custom domain - fall through to the normal app, same as before this existed.
  }

  if (!isProtectedPath(pathname)) return NextResponse.next()

  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET })
  if (!token) {
    const signInUrl = new URL('/sign-in', request.url)
    return NextResponse.redirect(signInUrl)
  }
  if (pathname.startsWith('/admin') && !(token as { isAdmin?: boolean }).isAdmin) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }
  return NextResponse.next()
}

export const config = {
  matcher: ['/', '/dashboard/:path*', '/admin/:path*', '/account/:path*', '/builder/:path*'],
}
