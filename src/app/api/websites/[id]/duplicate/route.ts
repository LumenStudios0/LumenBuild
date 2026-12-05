import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { slugifyToSubdomain } from '@/lib/subdomains'

export async function POST(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const original = await db.website.findFirst({
    where: { id: params.id, userId },
    include: { currentVersion: true, serverInfo: true, settings: true },
  })
  if (!original) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const subscription = await db.userSubscription.findUnique({ where: { userId }, include: { plan: true } })
  const currentCount = await db.website.count({ where: { userId } })
  if (subscription && currentCount >= subscription.plan.maxWebsites) {
    return NextResponse.json(
      { error: `Your ${subscription.plan.name} plan allows ${subscription.plan.maxWebsites} website(s). Upgrade to duplicate this one.` },
      { status: 403 },
    )
  }

  const name = `${original.name} (copy)`
  const subdomain = await slugifyToSubdomain(name)

  const copy = await db.website.create({
    data: {
      userId,
      name,
      subdomain,
      status: original.currentVersion ? 'READY' : 'DRAFT',
      // Prisma's JSON input types reject the nullable JSON values read back from the database, so the
      // copied row is cast to the create input shape here. The fields themselves come straight from the original row.
      serverInfo: original.serverInfo
        ? { create: (({ id: _id, websiteId: _websiteId, ...fields }) => fields)(original.serverInfo) as never }
        : undefined,
      settings: original.settings
        ? { create: (({ id: _id, websiteId: _websiteId, ...fields }) => fields)(original.settings) as never }
        : undefined,
      versions: original.currentVersion
        ? {
            create: {
              label: 'Duplicated',
              content: original.currentVersion.content as object,
              prompt: original.currentVersion.prompt,
            },
          }
        : undefined,
    },
    include: { versions: true },
  })

  if (copy.versions[0]) {
    await db.website.update({ where: { id: copy.id }, data: { currentVersionId: copy.versions[0].id } })
  }

  return NextResponse.json({ website: copy })
}
