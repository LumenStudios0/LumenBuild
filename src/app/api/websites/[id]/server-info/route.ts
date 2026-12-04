import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

// Spec Step 10: server details the owner configures themselves - never invented by the AI, never
// guessed by the backend. This is the only place these fields are written.
const votingLinkSchema = z.object({ siteName: z.string().min(1).max(60), url: z.string().url() })
const staffMemberSchema = z.object({
  name: z.string().min(1).max(60),
  role: z.string().min(1).max(60),
  imageUrl: z.string().url().optional().or(z.literal('')),
})

const bodySchema = z.object({
  serverName: z.string().max(60).optional().nullable(),
  javaIp: z.string().max(255).optional().nullable(),
  bedrockIp: z.string().max(255).optional().nullable(),
  port: z.number().int().min(1).max(65535).optional().nullable(),
  description: z.string().max(2000).optional().nullable(),
  version: z.string().max(60).optional().nullable(),
  serverType: z.string().max(60).optional().nullable(),
  discordInvite: z.string().url().optional().nullable().or(z.literal('')),
  votingLinks: z.array(votingLinkSchema).max(20).optional(),
  staff: z.array(staffMemberSchema).max(50).optional(),
})

async function requireOwnedWebsite(userId: string, websiteId: string) {
  return db.website.findFirst({ where: { id: websiteId, userId } })
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await requireOwnedWebsite(userId, params.id)
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid server info', details: parsed.error.flatten() }, { status: 400 })

  const data = parsed.data
  const serverInfo = await db.websiteServerInfo.upsert({
    where: { websiteId: website.id },
    create: {
      websiteId: website.id,
      serverName: data.serverName || null,
      javaIp: data.javaIp || null,
      bedrockIp: data.bedrockIp || null,
      port: data.port ?? null,
      description: data.description || null,
      version: data.version || null,
      serverType: data.serverType || null,
      discordInvite: data.discordInvite || null,
      votingLinks: data.votingLinks ?? [],
      staff: data.staff ?? [],
    },
    update: {
      ...(data.serverName !== undefined && { serverName: data.serverName || null }),
      ...(data.javaIp !== undefined && { javaIp: data.javaIp || null }),
      ...(data.bedrockIp !== undefined && { bedrockIp: data.bedrockIp || null }),
      ...(data.port !== undefined && { port: data.port }),
      ...(data.description !== undefined && { description: data.description || null }),
      ...(data.version !== undefined && { version: data.version || null }),
      ...(data.serverType !== undefined && { serverType: data.serverType || null }),
      ...(data.discordInvite !== undefined && { discordInvite: data.discordInvite || null }),
      ...(data.votingLinks !== undefined && { votingLinks: data.votingLinks }),
      ...(data.staff !== undefined && { staff: data.staff }),
    },
  })

  return NextResponse.json({ serverInfo })
}
