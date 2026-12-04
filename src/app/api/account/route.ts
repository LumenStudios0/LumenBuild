import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

// Spec Step 26: "Deleting an account must require confirmation" (enforced client-side with a
// double confirm() in account-actions.tsx) "and the backend must properly handle the user's
// project data". Cascade deletes (onDelete: Cascade in schema.prisma) remove every website,
// version, store package, Tebex integration, and usage record owned by this user along with the
// User row itself - nothing is left orphaned or silently retained.
export async function DELETE(_request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  await db.systemLog.create({
    data: { userId, category: 'ADMIN_ACTION', message: 'User deleted their own account' },
  })
  await db.user.delete({ where: { id: userId } })

  return NextResponse.json({ ok: true })
}
