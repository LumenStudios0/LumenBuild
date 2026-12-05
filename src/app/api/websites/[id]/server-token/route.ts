import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { hashServerToken, newServerToken } from '@/lib/server-token'

// Creates a new plugin token for one of the owner's sites. Replaces any earlier token, which stops working.
// The plain token is returned only in this response.
export async function POST(_request: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const token = newServerToken()
  await db.website.update({
    where: { id: website.id },
    data: { serverTokenHash: hashServerToken(token), serverTokenCreatedAt: new Date() },
  })
  return NextResponse.json({ token })
}
