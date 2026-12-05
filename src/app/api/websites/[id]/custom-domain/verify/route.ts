import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { domainHasVerificationTxt } from '@/lib/custom-domains'

// Owner-only. Checks DNS for the TXT record the dashboard asked the owner to add, and marks the
// domain verified if it matches. A miss is not an error - DNS changes can take a while to spread,
// so the owner is told to wait and try again rather than that something is broken.
export async function POST(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const custom = await db.customDomain.findFirst({ where: { websiteId: website.id } })
  if (!custom) return NextResponse.json({ error: 'No domain is connected yet' }, { status: 404 })

  const ok = await domainHasVerificationTxt(custom.domain, custom.verificationToken)
  if (ok && !custom.verified) {
    await db.customDomain.update({ where: { id: custom.id }, data: { verified: true, verifiedAt: new Date() } })
  }
  return NextResponse.json({ verified: ok })
}
