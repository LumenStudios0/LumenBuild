import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { websiteForServerToken } from '@/lib/server-token'

// retry=false means some commands already ran, so the delivery must not run again.
const resultSchema = z.object({
  ok: z.boolean(),
  error: z.string().max(500).optional(),
  retry: z.boolean().optional(),
})

// The plugin reports whether every command ran. A failed delivery is retried up to 5 times.
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const website = await websiteForServerToken(request.headers.get('authorization'))
  if (!website) return NextResponse.json({ error: 'Invalid token' }, { status: 401 })

  const parsed = resultSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid result' }, { status: 400 })

  const delivery = await db.storeDelivery.findFirst({ where: { id: params.id, websiteId: website.id } })
  if (!delivery) return NextResponse.json({ error: 'Delivery not found' }, { status: 404 })
  if (delivery.status !== 'PENDING') return NextResponse.json({ ok: true, status: delivery.status })

  const attempts = delivery.attempts + 1
  const updated = await db.storeDelivery.update({
    where: { id: delivery.id },
    data: parsed.data.ok
      ? { status: 'DELIVERED', attempts, deliveredAt: new Date(), lastError: null }
      : {
          status: attempts >= 5 || parsed.data.retry === false ? 'FAILED' : 'PENDING',
          attempts,
          lastError: parsed.data.error ?? 'Unknown error',
        },
  })
  return NextResponse.json({ ok: true, status: updated.status })
}
