import { withAuth } from 'next-auth/middleware'
import { NextResponse } from 'next/server'

// Server-side route protection (spec section 19: "use server-side role checks"). This runs before
// any page or API route under the matched paths, so a disabled client-side check can't bypass it.
export default withAuth(
  function middleware(request) {
    const token = request.nextauth.token as { isAdmin?: boolean } | null
    if (request.nextUrl.pathname.startsWith('/admin') && !token?.isAdmin) {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
    return NextResponse.next()
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
    pages: { signIn: '/sign-in' },
  },
)

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*', '/account/:path*', '/builder/:path*'],
}
