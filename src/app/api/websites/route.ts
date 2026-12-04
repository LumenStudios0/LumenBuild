import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { slugifyToSubdomain } from '@/lib/subdomains'

const createSchema = z.object({ name: z.string().min(1).max(60) })

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'A website name is required' }, { status: 400 })

  const subscription = await db.userSubscription.findUnique({ where: { userId }, include: { plan: true } })
  if (!subscription) return NextResponse.json({ error: 'No active subscription found for this account' }, { status: 403 })

  const currentCount = await db.website.count({ where: { userId } })
  if (currentCount >= subscription.plan.maxWebsites) {
    return NextResponse.json(
      { error: `Your ${subscription.plan.name} plan allows ${subscription.plan.maxWebsites} website(s). Upgrade to create more.` },
      { status: 403 },
    )
  }

  const subdomain = await slugifyToSubdomain(parsed.data.name)

  const website = await db.website.create({
    data: { userId, name: parsed.data.name, subdomain, status: 'DRAFT' },
  })

  await db.systemLog.create({
    data: { userId, category: 'WEBSITE_CREATE', message: `Created website "${website.name}"`, metadata: { websiteId: website.id } },
  })

  return NextResponse.json({ website })
}
