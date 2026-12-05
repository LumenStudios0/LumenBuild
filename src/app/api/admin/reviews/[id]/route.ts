import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'

const bodySchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  note: z.string().trim().max(1000).optional().nullable(),
})

// Support level 2 and above review sites. Approving publishes the site; rejecting keeps it offline and
// returns the note to the owner.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const reviewerId = (session.user as { id: string }).id
  const actor = await getStaffContext(reviewerId)
  if (!hasPermission(actor, 'reviews.review')) return NextResponse.json({ error: 'Not authorized' }, { status: 403 })

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid decision' }, { status: 400 })
  if (parsed.data.decision === 'REJECT' && !parsed.data.note) {
    return NextResponse.json({ error: 'Add a note explaining what the owner needs to change' }, { status: 400 })
  }

  const website = await db.website.findUnique({ where: { id: params.id }, select: { id: true, name: true, reviewStatus: true, subdomain: true, userId: true } })
  if (!website || website.reviewStatus !== 'PENDING') return NextResponse.json({ error: 'This site is not waiting for review' }, { status: 404 })

  const approved = parsed.data.decision === 'APPROVE'
  await db.website.update({
    where: { id: website.id },
    data: {
      reviewStatus: approved ? 'APPROVED' : 'REJECTED',
      reviewedAt: new Date(),
      reviewedById: reviewerId,
      reviewNote: parsed.data.note || null,
      ...(approved ? { published: true, publishedAt: new Date(), status: 'PUBLISHED' } : { published: false }),
    },
  })
  await db.adminActionLog
    .create({ data: { adminId: reviewerId, action: `SITE_REVIEW_${approved ? 'APPROVED' : 'REJECTED'}`, targetType: 'website', targetId: website.id, metadata: { note: parsed.data.note ?? null } } })
    .catch(() => undefined)

  return NextResponse.json({ ok: true, published: approved })
}
