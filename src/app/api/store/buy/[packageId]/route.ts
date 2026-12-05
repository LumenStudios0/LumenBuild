import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getStripe } from '@/lib/billing'
import { STORE_PLATFORM_FEE_PERCENT } from '@/lib/store-fees'

// Public. A buyer clicks Buy on a published storefront; we create a one-time Checkout Session on the
// platform account and route the money to the owner's connected account (destination charge).
// Only published, visible packages on sites whose owner finished payout setup can be bought.
export async function GET(request: NextRequest, { params }: { params: { packageId: string } }) {
  const pkg = await db.storePackage.findFirst({
    where: {
      id: params.packageId,
      visible: true,
      website: { published: true, stripePayoutsReady: true, stripeAccountId: { not: null } },
    },
    include: { website: { select: { subdomain: true, stripeAccountId: true } } },
  })
  if (!pkg || !pkg.website.stripeAccountId) return new NextResponse('Not available', { status: 404 })
  // Stripe rejects charges under 50 cents (USD).
  if (pkg.priceCents < 50) return new NextResponse('This package is not available for purchase', { status: 400 })
  // Global limit: once enough purchases are recorded, the package is sold out.
  if (pkg.globalLimit !== null) {
    const sold = await db.storePurchase.count({ where: { packageId: pkg.id } })
    if (sold >= pkg.globalLimit) return new NextResponse('Sold out', { status: 409 })
  }

  const origin = new URL(request.url).origin
  const session = await getStripe().checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: pkg.priceCents,
          product_data: { name: pkg.name.slice(0, 250), description: pkg.description?.slice(0, 500) || undefined },
        },
      },
    ],
    payment_intent_data: {
      application_fee_amount: Math.round((pkg.priceCents * STORE_PLATFORM_FEE_PERCENT) / 100),
      transfer_data: { destination: pkg.website.stripeAccountId },
      metadata: { packageId: pkg.id, subdomain: pkg.website.subdomain },
    },
    metadata: { packageId: pkg.id, subdomain: pkg.website.subdomain },
    // Send buyers back to the store page on the platform; it's the one URL we know is live.
    success_url: `${origin}/sites/${encodeURIComponent(pkg.website.subdomain)}?purchase=success`,
    cancel_url: `${origin}/sites/${encodeURIComponent(pkg.website.subdomain)}?purchase=cancelled`,
  })
  if (!session.url) return new NextResponse('Could not start checkout', { status: 500 })
  return NextResponse.redirect(session.url, 303)
}
