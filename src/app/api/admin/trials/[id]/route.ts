import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'

const bodySchema = z.object({ active: z.boolean() })

// Turn a code on or off. Existing trials already granted keep running.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'trials.grant')) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  await db.trialCode.update({ where: { id: params.id }, data: { active: parsed.data.active } })
  return NextResponse.json({ ok: true })
}
