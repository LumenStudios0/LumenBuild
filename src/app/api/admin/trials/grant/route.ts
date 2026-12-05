import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'
import { grantTrial } from '@/lib/trials'

const bodySchema = z.object({
  email: z.string().trim().email(),
  planId: z.string().min(1),
  days: z.number().int().min(1).max(365),
})

// Support level 3 and above give a free trial straight to a customer account, by email.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'trials.grant')) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Enter an email, a plan and a number of days' }, { status: 400 })

  const user = await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } })
  if (!user) return NextResponse.json({ error: 'No account with that email' }, { status: 404 })

  const endsAt = await grantTrial(user.id, parsed.data.planId, parsed.data.days)
  await db.adminActionLog
    .create({ data: { adminId: actor.userId, action: 'TRIAL_GRANTED', targetType: 'user', targetId: user.id, metadata: { planId: parsed.data.planId, days: parsed.data.days } } })
    .catch(() => undefined)
  return NextResponse.json({ ok: true, endsAt })
}
