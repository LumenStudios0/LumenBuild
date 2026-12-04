import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

// Spec Step 20: "During beta, subscription upgrades should not charge real money." This records
// the request (visible to Lumen staff via system logs / a future admin queue) instead of either
// charging anything or pretending the plan changed - the user's actual plan is untouched until a
// human applies it.
const bodySchema = z.object({ planId: z.string().min(1) })

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'A plan is required' }, { status: 400 })

  const plan = await db.subscriptionPlan.findUnique({ where: { id: parsed.data.planId } })
  if (!plan) return NextResponse.json({ error: 'Plan not found' }, { status: 404 })

  await db.systemLog.create({
    data: {
      userId,
      category: 'SUBSCRIPTION_CHANGE',
      message: `Requested upgrade to ${plan.name} (beta - no charge, needs manual staff action)`,
      metadata: { planId: plan.id },
    },
  })

  return NextResponse.json({ ok: true })
}
