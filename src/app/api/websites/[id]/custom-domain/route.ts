import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { isValidCustomDomain, newVerificationToken, normalizeDomain } from '@/lib/custom-domains'

const schema = z.object({ domain: z.string().min(1).max(255) })

// Owner-only. Connects (or replaces) the one custom domain a site can have, gated by the owner's
// plan (SubscriptionPlan.customDomainAllowed). The new domain starts unverified - see the
// verify/ route for how ownership is confirmed before the domain is served or gets a certificate.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const subscription = await db.userSubscription.findUnique({
    where: { userId },
    select: { plan: { select: { customDomainAllowed: true, name: true } } },
  })
  if (!subscription?.plan.customDomainAllowed) {
    return NextResponse.json(
      { error: 'Custom domains need a Pro, Ultimate or Ultra plan. Upgrade from the Subscription page.' },
      { status: 403 },
    )
  }

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Enter a domain' }, { status: 400 })
  const domain = normalizeDomain(parsed.data.domain)
  if (!isValidCustomDomain(domain)) {
    return NextResponse.json({ error: 'Enter a real domain, like store.yourserver.com' }, { status: 400 })
  }

  const token = newVerificationToken()
  try {
    // Only one active custom domain per site - replacing clears out any previous attempt.
    await db.$transaction([
      db.customDomain.deleteMany({ where: { websiteId: website.id } }),
      db.customDomain.create({
        data: { websiteId: website.id, domain, verificationToken: token },
      }),
    ])
  } catch (err) {
    const code = (err as { code?: string }).code
    if (code === 'P2002') {
      return NextResponse.json({ error: 'That domain is already connected to a LumenBuild site.' }, { status: 409 })
    }
    throw err
  }

  return NextResponse.json({ ok: true, domain, token })
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  await db.customDomain.deleteMany({ where: { websiteId: website.id } })
  return NextResponse.json({ ok: true })
}
