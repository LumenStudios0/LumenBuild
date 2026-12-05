import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { grantTrial } from '@/lib/trials'

const bodySchema = z.object({ code: z.string().trim().min(3).max(64) })

// A customer redeems a trial code. Each code works once per customer and only up to its use limit.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Enter a code' }, { status: 400 })
  const code = parsed.data.code.toUpperCase()

  const trial = await db.trialCode.findUnique({ where: { code }, include: { plan: true } })
  if (!trial || !trial.active) return NextResponse.json({ error: 'That code is not valid' }, { status: 404 })
  if (trial.expiresAt && trial.expiresAt.getTime() < Date.now()) return NextResponse.json({ error: 'That code has expired' }, { status: 400 })
  if (trial.uses >= trial.maxUses) return NextResponse.json({ error: 'That code has already been fully used' }, { status: 400 })

  const already = await db.trialRedemption.findUnique({ where: { codeId_userId: { codeId: trial.id, userId } } })
  if (already) return NextResponse.json({ error: 'You have already used this code' }, { status: 400 })

  // Claim the use first. The increment only succeeds while uses are below the limit, so two people
  // redeeming at once can't both take the last use.
  const claimed = await db.trialCode.updateMany({
    where: { id: trial.id, uses: { lt: trial.maxUses }, active: true },
    data: { uses: { increment: 1 } },
  })
  if (claimed.count === 0) return NextResponse.json({ error: 'That code has already been fully used' }, { status: 400 })

  await db.trialRedemption.create({ data: { codeId: trial.id, userId } })
  const endsAt = await grantTrial(userId, trial.planId, trial.days)
  return NextResponse.json({ ok: true, plan: trial.plan.name, endsAt })
}
