import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStripe } from '@/lib/billing'

// Owner-only. Opens the owner's own Stripe Express dashboard, where they change their bank account,
// see every payout and fill in anything Stripe asks for. The link is single-use and short-lived.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { stripeAccountId: true } })
  if (!website?.stripeAccountId) return NextResponse.json({ error: 'Connect payouts first' }, { status: 400 })

  const link = await getStripe().accounts.createLoginLink(website.stripeAccountId)
  return NextResponse.redirect(link.url, 303)
}
