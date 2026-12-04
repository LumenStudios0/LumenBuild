import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

// Saves a hand-edited site (from the canvas editor) as a new version. Manual edits never call the
// AI, so they cost no credits. The stored document uses the same shape the AI produces, so the
// renderer, version history and AI edit calls all keep working on it.
const elementSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(['heading', 'text', 'button', 'image', 'box']),
  x: z.number().min(0).max(5000),
  y: z.number().min(0).max(20000),
  width: z.number().min(4).max(5000),
  height: z.number().min(4).max(5000),
  text: z.string().max(2000).optional(),
  href: z.string().max(2000).optional(),
  src: z.string().max(2000).optional(),
})

const bodySchema = z.object({
  document: z.object({
    theme: z.record(z.unknown()).optional(),
    sections: z.array(z.object({ type: z.string(), props: z.record(z.unknown()).optional() })).optional(),
    elements: z.array(elementSchema).max(500),
    canvasHeight: z.number().min(200).max(20000).optional(),
  }),
  label: z.string().max(120).optional(),
})

export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid document' }, { status: 400 })

  const version = await db.websiteVersion.create({
    data: {
      websiteId: website.id,
      label: parsed.data.label ?? 'Manual edit',
      content: parsed.data.document as object,
      createdBy: null, // AiUsageKind enum: null marks a manual edit, not an AI call
      prompt: null,
    },
  })

  await db.website.update({
    where: { id: website.id },
    data: { currentVersionId: version.id },
  })

  return NextResponse.json({ versionId: version.id })
}
