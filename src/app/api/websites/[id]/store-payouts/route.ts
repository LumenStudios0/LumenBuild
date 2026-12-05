import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStripe } from '@/lib/billing'

// Owner-only. Starts (or resumes) Stripe Connect Express onboarding. Stripe's hosted pages collect
// the owner's identity and bank details - none of that ever reaches or is stored by LumenBuild.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    select: { id: true, name: true, stripeAccountId: true },
  })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const stripe = getStripe()
  let accountId = website.stripeAccountId
  if (!accountId) {
    const account = await stripe.accounts.create({
      type: 'express',
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      business_profile: { name: website.name.slice(0, 100) },
      metadata: { websiteId: website.id, userId },
    })
    accountId = account.id
    await db.website.update({ where: { id: website.id }, data: { stripeAccountId: accountId } })
  }

  const origin = new URL(request.url).origin
  const link = await stripe.accountLinks.create({
    account: accountId,
    type: 'account_onboarding',
    refresh_url: `${origin}/api/websites/${website.id}/store-payouts`,
    return_url: `${origin}/dashboard/${website.id}/store?payouts=returned`,
  })
  return NextResponse.redirect(link.url, 303)
}

// Re-reads the account from Stripe and records whether it can take payments yet.
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true, stripeAccountId: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })
  if (!website.stripeAccountId) return NextResponse.json({ ready: false })

  const account = await getStripe().accounts.retrieve(website.stripeAccountId)
  const ready = Boolean(account.charges_enabled && account.details_submitted)
  await db.website.update({ where: { id: website.id }, data: { stripePayoutsReady: ready } })
  return NextResponse.json({ ready })
}
