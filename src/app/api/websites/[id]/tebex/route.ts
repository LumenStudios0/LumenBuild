import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

// Spec Step 15: "do not claim that a Tebex integration is fully connected until the required
// configuration has been completed" - connected is simply "has a store URL saved", there is no
// further handshake to fake here during beta (no credentials are stored, just the public store
// URL customers get linked to).
const bodySchema = z.object({ storeUrl: z.string().url() })

async function requireOwnedWebsite(userId: string, websiteId: string) {
  return db.website.findFirst({ where: { id: websiteId, userId } })
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await requireOwnedWebsite(userId, params.id)
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'A valid Tebex store URL is required' }, { status: 400 })

  const integration = await db.tebexIntegration.upsert({
    where: { websiteId: website.id },
    create: { websiteId: website.id, storeUrl: parsed.data.storeUrl, connected: true, lastCheckedAt: new Date() },
    update: { storeUrl: parsed.data.storeUrl, connected: true, lastCheckedAt: new Date() },
  })

  return NextResponse.json({ integration })
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await requireOwnedWebsite(userId, params.id)
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  await db.tebexIntegration.deleteMany({ where: { websiteId: website.id } })
  return NextResponse.json({ ok: true })
}
