import type { NextAuthOptions } from 'next-auth'
import GoogleProvider from 'next-auth/providers/google'
import DiscordProvider from 'next-auth/providers/discord'
import { PrismaAdapter } from '@next-auth/prisma-adapter'
import { db } from '@/lib/db'
import { provisionNewUser } from '@/lib/accounts'

// Server-side auth configuration. Nothing here is ever sent to the client; routes that need to
// know "who is this request from" import `getServerSession(authOptions)`, never a client-trusted
// value. See src/app/api/auth/[...nextauth]/route.ts for where this is mounted.
export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(db),
  // JWT (not "database") strategy: middleware.ts runs at the edge and reads the session via
  // next-auth's getToken(), which only decodes a JWT cookie - a database-strategy session cookie
  // is just an opaque token id and would make middleware's isAdmin check silently always false.
  session: { strategy: 'jwt' },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    }),
    DiscordProvider({
      clientId: process.env.DISCORD_CLIENT_ID ?? '',
      clientSecret: process.env.DISCORD_CLIENT_SECRET ?? '',
      // Required by the OIDC provider check; without it Discord sign-in fails with "issuer must be configured".
      issuer: 'https://discord.com',
    }),
  ],
  pages: {
    signIn: '/sign-in',
    error: '/sign-in',
  },
  callbacks: {
    async jwt({ token, user }) {
      // `user` is only present on initial sign-in; on later requests re-read isAdmin from the
      // database so a staff grant/revoke takes effect without forcing the user to sign out.
      const userId = user?.id ?? (token.sub as string | undefined)
      if (userId) {
        const dbUser = await db.user.findUnique({ where: { id: userId }, select: { isAdmin: true, disabled: true } })
        token.sub = userId
        token.isAdmin = dbUser?.isAdmin ?? false
        token.disabled = dbUser?.disabled ?? false
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        ;(session.user as typeof session.user & { id: string; isAdmin: boolean }).id = token.sub as string
        ;(session.user as typeof session.user & { id: string; isAdmin: boolean }).isAdmin = Boolean(token.isAdmin)
      }
      return session
    },
    async signIn({ user }) {
      const existing = await db.user.findUnique({ where: { id: user.id }, select: { disabled: true } })
      if (existing?.disabled) return false // blocked accounts cannot sign back in
      return true
    },
  },
  events: {
    // Runs once, right after the adapter creates a brand-new user row. This is where a fresh
    // account gets its Free plan subscription + starting token balance - NOT on every sign-in,
    // and never from a value the client sent us.
    async createUser({ user }) {
      await provisionNewUser(user.id)
    },
  },
}
