import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { z } from 'zod'
import { authOptions } from '@/lib/auth'
import { getPublishableKey, getStripe, PRICE_INFO } from '@/lib/billing'

const bodySchema = z.object({ priceId: z.string().min(1) })

// Creates an embedded Stripe Checkout session for one subscription price. Only price IDs from our
// allowlist (PRICE_INFO) are accepted, so the client can't pick an arbitrary Stripe price.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'A price is required' }, { status: 400 })

  const info = PRICE_INFO[parsed.data.priceId]
  if (!info) return NextResponse.json({ error: 'Unknown price' }, { status: 400 })

  const origin = process.env.NEXTAUTH_URL ?? new URL(request.url).origin

  try {
    const checkout = await getStripe().checkout.sessions.create({
      ui_mode: 'embedded',
      mode: 'subscription',
      line_items: [{ price: parsed.data.priceId, quantity: 1 }],
      client_reference_id: userId,
      customer_email: session.user.email ?? undefined,
      // Automatic-renewal disclosure, shown on the pay button before the first charge.
      custom_text: {
        submit: {
          message:
            'This subscription renews automatically each billing period until you cancel. You can cancel any time from your subscription page. Refunds follow lumenbuild.net/legal/refund-policy.',
        },
      },
      metadata: { userId, priceId: parsed.data.priceId, tier: info.tier, period: info.period },
      subscription_data: {
        metadata: { userId, tier: info.tier, period: info.period },
      },
      return_url: `${origin}/dashboard/subscription/return?session_id={CHECKOUT_SESSION_ID}`,
    })

    return NextResponse.json({ clientSecret: checkout.client_secret, publishableKey: getPublishableKey() })
  } catch (err) {
    console.error('[billing] checkout session failed', err)
    return NextResponse.json({ error: 'Could not start checkout. Try again.' }, { status: 500 })
  }
}
