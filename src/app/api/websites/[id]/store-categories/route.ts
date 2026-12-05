import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

const createSchema = z.object({ name: z.string().trim().min(1).max(60) })

async function ownedWebsite(userId: string, websiteId: string) {
  return db.website.findFirst({ where: { id: websiteId, userId }, select: { id: true } })
}

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id
  if (!(await ownedWebsite(userId, params.id))) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const categories = await db.storeCategory.findMany({
    where: { websiteId: params.id },
    orderBy: { sortOrder: 'asc' },
  })
  return NextResponse.json({ categories })
}

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id
  if (!(await ownedWebsite(userId, params.id))) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'A category name is required (up to 60 characters)' }, { status: 400 })

  const count = await db.storeCategory.count({ where: { websiteId: params.id } })
  const category = await db.storeCategory.create({
    data: { websiteId: params.id, name: parsed.data.name, sortOrder: count },
  })
  return NextResponse.json({ category })
}
