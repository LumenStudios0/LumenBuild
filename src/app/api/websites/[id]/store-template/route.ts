import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { STORE_TEMPLATE_KEYS } from '@/lib/store-templates'

const schema = z.object({ template: z.enum(STORE_TEMPLATE_KEYS) })

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Unknown store template' }, { status: 400 })

  await db.website.update({ where: { id: website.id }, data: { storeTemplate: parsed.data.template } })
  return NextResponse.json({ template: parsed.data.template })
}
