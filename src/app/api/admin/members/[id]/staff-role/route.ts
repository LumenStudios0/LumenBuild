import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission, ROLE_RANK, STAFF_ROLES, type StaffRoleKey } from '@/lib/staff'

const bodySchema = z.object({ role: z.enum(STAFF_ROLES).nullable() })

// Changing a staff position. Owners can set any role. Studio leads can only set roles below their
// own rank, and can't change anyone already at or above their rank.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'members.manage_staff') || !actor.role) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  }
  if (params.id === actor.userId) {
    return NextResponse.json({ error: 'You cannot change your own staff role' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
  const newRole = parsed.data.role as StaffRoleKey | null

  const target = await db.user.findUnique({ where: { id: params.id }, select: { id: true, isAdmin: true, staffRole: true } })
  if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 })

  if (actor.role !== 'OWNER') {
    const actorRank = ROLE_RANK[actor.role]
    if (newRole && ROLE_RANK[newRole] >= actorRank) {
      return NextResponse.json({ error: 'You can only give roles below your own' }, { status: 403 })
    }
    const targetRole = target.isAdmin ? ((target.staffRole ?? 'OWNER') as StaffRoleKey) : null
    if (targetRole && ROLE_RANK[targetRole] >= actorRank) {
      return NextResponse.json({ error: 'You cannot change a staff member at or above your rank' }, { status: 403 })
    }
  }

  await db.user.update({
    where: { id: params.id },
    data: newRole ? { staffRole: newRole, isAdmin: true } : { staffRole: null, isAdmin: false },
  })
  await db.adminActionLog
    .create({
      data: { adminId: actor.userId, action: 'STAFF_ROLE_CHANGED', targetType: 'user', targetId: params.id, metadata: { role: newRole } },
    })
    .catch(() => undefined)

  return NextResponse.json({ ok: true, role: newRole })
}
