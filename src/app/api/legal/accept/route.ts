import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { ACCEPTANCE_NAMES, LEGAL_VERSION } from '@/lib/legal'

// Records that the signed-in user accepted the current legal version. Every item must be ticked.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.redirect(new URL('/sign-in', request.url), 303)
  const userId = (session.user as { id: string }).id

  const form = await request.formData()
  const allTicked = ACCEPTANCE_NAMES.every((name) => form.get(name) === 'yes')
  if (!allTicked) return NextResponse.redirect(new URL('/accept-terms?error=1', request.url), 303)

  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { legalVersion: LEGAL_VERSION, legalAcceptedAt: new Date() } }),
    db.systemLog.create({
      data: {
        userId,
        category: 'AUTH',
        message: `Accepted legal terms version ${LEGAL_VERSION}`,
        metadata: { legalVersion: LEGAL_VERSION, items: ACCEPTANCE_NAMES },
      },
    }),
  ])

  return NextResponse.redirect(new URL('/dashboard', request.url), 303)
}
