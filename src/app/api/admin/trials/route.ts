import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'

const createSchema = z.object({
  code: z.string().trim().min(4).max(32).regex(/^[A-Za-z0-9_-]+$/, 'Letters, numbers, dashes and underscores only'),
  planId: z.string().min(1),
  days: z.number().int().min(1).max(365),
  maxUses: z.number().int().min(1).max(100000),
  expiresAt: z.string().optional().nullable(),
})

async function requireTrials() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return null
  const actor = await getStaffContext((session.user as { id: string }).id)
  return hasPermission(actor, 'trials.grant') ? actor : null
}

export async function GET() {
  const actor = await requireTrials()
  if (!actor) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  const codes = await db.trialCode.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { plan: { select: { name: true } } } })
  return NextResponse.json({ codes })
}

export async function POST(request: NextRequest) {
  const actor = await requireTrials()
  if (!actor) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid code' }, { status: 400 })
  const code = parsed.data.code.toUpperCase()
  if (await db.trialCode.findUnique({ where: { code } })) return NextResponse.json({ error: 'That code already exists' }, { status: 400 })

  const created = await db.trialCode.create({
    data: {
      code,
      planId: parsed.data.planId,
      days: parsed.data.days,
      maxUses: parsed.data.maxUses,
      expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
      createdById: actor.userId,
    },
  })
  return NextResponse.json({ code: created })
}
