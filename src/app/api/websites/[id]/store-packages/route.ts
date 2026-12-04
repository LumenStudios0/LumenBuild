import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

const createSchema = z.object({
  name: z.string().min(1).max(60),
  description: z.string().max(500).optional().nullable(),
  priceCents: z.number().int().min(0).max(100_000_00),
  category: z.string().max(40).optional().nullable(),
  featured: z.boolean().optional(),
})

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid package - a name and price are required' }, { status: 400 })

  const count = await db.storePackage.count({ where: { websiteId: website.id } })
  const pkg = await db.storePackage.create({
    data: {
      websiteId: website.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      priceCents: parsed.data.priceCents,
      category: parsed.data.category || null,
      featured: parsed.data.featured ?? false,
      sortOrder: count,
    },
  })

  return NextResponse.json({ package: pkg })
}
