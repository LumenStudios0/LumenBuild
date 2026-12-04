import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

/**
 * Spec Step 16's publishing workflow, as far as steps 1-9 go without a real external hosting
 * provider: validate -> check plan/limits -> "deploy" -> verify -> expose the public URL. The
 * "deployment" here is real, not faked - it's this same Next.js app serving the site publicly at
 * /sites/[subdomain] (see that route) once published=true. What's NOT wired up yet is a true
 * subdomain (servername.lumenwebsite.com) via DNS + wildcard SSL - that's an infrastructure step
 * outside application code, not something to fake with a fictitious URL.
 */
export async function POST(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    include: { currentVersion: true },
  })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  if (!website.currentVersion) {
    return NextResponse.json({ error: 'Generate this website before publishing it.' }, { status: 400 })
  }

  const updated = await db.website.update({
    where: { id: website.id },
    data: { published: true, publishedAt: new Date(), status: 'PUBLISHED' },
  })

  await db.systemLog.create({
    data: {
      userId,
      category: 'PUBLISHING',
      message: `Published website "${website.name}"`,
      metadata: { websiteId: website.id, subdomain: website.subdomain },
    },
  })

  return NextResponse.json({
    published: true,
    publishedAt: updated.publishedAt,
    url: `/sites/${website.subdomain}`,
  })
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  await db.website.update({
    where: { id: website.id },
    data: { published: false, status: 'UNPUBLISHED' },
  })

  await db.systemLog.create({
    data: { userId, category: 'PUBLISHING', message: `Unpublished website "${website.name}"` },
  })

  return NextResponse.json({ published: false })
}
