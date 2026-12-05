import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { isValidModelKey } from '@/lib/ai/models'

const bodySchema = z.object({
  priceCentsMonthly: z.number().int().min(0).max(1_000_00),
  monthlyCredits: z.number().int().min(0),
  tokenRefillHours: z.number().int().min(1).max(24 * 365),
  allowedModels: z.array(z.string()).refine((models) => models.every(isValidModelKey), {
    message: 'Unknown AI model key',
  }),
  maxWebsites: z.number().int().min(0).max(1000),
  customDomainAllowed: z.boolean(),
  active: z.boolean(),
})

async function requireAdmin() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return null
  const userId = (session.user as { id: string }).id
  const user = await db.user.findUnique({ where: { id: userId }, select: { isAdmin: true } })
  return user?.isAdmin ? userId : null
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const adminUserId = await requireAdmin()
  if (!adminUserId) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid plan update' }, { status: 400 })

  const plan = await db.subscriptionPlan.update({ where: { id: params.id }, data: parsed.data })

  await db.adminActionLog.create({
    data: {
      adminId: adminUserId,
      action: 'UPDATE_PLAN',
      targetType: 'SubscriptionPlan',
      targetId: plan.id,
      metadata: parsed.data,
    },
  })

  return NextResponse.json({ plan: { ...plan, storageBytesLimit: plan.storageBytesLimit.toString() } })
}
