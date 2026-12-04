import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

const bodySchema = z.object({ disabled: z.boolean() })

async function requireAdmin() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return null
  const userId = (session.user as { id: string }).id
  const user = await db.user.findUnique({ where: { id: userId }, select: { isAdmin: true } })
  return user?.isAdmin ? userId : null
}

// Spec Step 27: "Disable abusive accounts." Disabling, not deleting - this blocks future sign-ins
// (src/lib/auth.ts's signIn callback reads `disabled` from the database on every attempt) without
// touching the account's data. Note: a session the user already holds when disabled stays valid
// until its JWT naturally expires - actively revoking a live session is not built yet.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const adminUserId = await requireAdmin()
  if (!adminUserId) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  const target = await db.user.findUnique({ where: { id: params.id }, select: { isAdmin: true } })
  if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 })
  if (target.isAdmin) return NextResponse.json({ error: 'Cannot disable an admin account' }, { status: 403 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

  const user = await db.user.update({
    where: { id: params.id },
    data: {
      disabled: parsed.data.disabled,
      disabledAt: parsed.data.disabled ? new Date() : null,
      disabledReason: parsed.data.disabled ? 'Disabled by admin' : null,
    },
  })

  await db.adminActionLog.create({
    data: {
      adminId: adminUserId,
      action: parsed.data.disabled ? 'DISABLE_USER' : 'ENABLE_USER',
      targetType: 'User',
      targetId: user.id,
    },
  })

  return NextResponse.json({ disabled: user.disabled })
}
