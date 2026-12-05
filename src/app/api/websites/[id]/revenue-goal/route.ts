import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

const schema = z.object({ goalCents: z.number().int().min(100).max(1_000_000_000).nullable() })

// Sets the monthly net revenue goal. Send null to remove it.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Enter a goal of at least $1' }, { status: 400 })

  await db.website.update({ where: { id: website.id }, data: { revenueGoalCents: parsed.data.goalCents } })
  return NextResponse.json({ ok: true })
}
