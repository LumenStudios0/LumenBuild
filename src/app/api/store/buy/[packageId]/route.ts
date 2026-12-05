import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getStripe } from '@/lib/billing'
import { ownerFeeBps } from '@/lib/store-fee-owner'
import { platformFeeFor, stripeFeeEstimateFor } from '@/lib/store-fees'
import { MINECRAFT_NAME_PATTERN } from '@/lib/server-token'

// Asks for the in-game name before checkout. Plain HTML, GET form, no scripts.
function nameForm(packageId: string, productName: string, invalid: boolean) {
  return new NextResponse(
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Enter your Minecraft name</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#07060b;color:#f5f0ff;font-family:system-ui,sans-serif}
form{background:#12101a;padding:28px;border-radius:12px;width:min(92vw,380px);border:1px solid rgba(255,255,255,.08)}
input{width:100%;padding:10px 12px;border-radius:8px;border:1px solid rgba(255,255,255,.15);background:#0a0810;color:#f5f0ff;box-sizing:border-box;font-size:16px}
button{margin-top:14px;width:100%;padding:12px;border:0;border-radius:8px;background:#7b3ff2;color:#fff;font-weight:700;font-size:15px;cursor:pointer}
.err{color:#ff8a8a;font-size:14px}.muted{color:#877d98;font-size:13px}</style></head><body>
<form method="get" action="/api/store/buy/${packageId}">
<h1 style="font-size:20px;margin:0 0 8px">${productName.replace(/[<>&"]/g, '')}</h1>
<p class="muted">Enter the Minecraft name that should receive this purchase.</p>
${invalid ? '<p class="err">That is not a valid Minecraft name (3 to 16 letters, numbers or underscores).</p>' : ''}
<input name="mc" maxlength="16" autocomplete="off" placeholder="YourMinecraftName" required />
<button type="submit">Continue to payment</button></form></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )
}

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
    include: {
      website: { select: { userId: true, subdomain: true, stripeAccountId: true } },
      categoryRef: { select: { visible: true } },
    },
  })
  if (!pkg || !pkg.website.stripeAccountId) return new NextResponse('Not available', { status: 404 })
  // A package in a hidden category is not on the storefront, so it cannot be bought either.
  if (pkg.categoryRef && !pkg.categoryRef.visible) return new NextResponse('Not available', { status: 404 })
  // Stripe rejects charges under 50 cents (USD).
  if (pkg.priceCents < 50) return new NextResponse('This package is not available for purchase', { status: 400 })
  // Global limit: once enough purchases are recorded, the package is sold out.
  if (pkg.globalLimit !== null) {
    const sold = await db.storePurchase.count({ where: { packageId: pkg.id } })
    if (sold >= pkg.globalLimit) return new NextResponse('Sold out', { status: 409 })
  }

  const mc = new URL(request.url).searchParams.get('mc')?.trim() ?? ''
  if (!mc) return nameForm(pkg.id, pkg.name, false)
  if (!MINECRAFT_NAME_PATTERN.test(mc)) return nameForm(pkg.id, pkg.name, true)

  // The platform fee depends on the owner's plan: 0.5% on Ultimate and Ultra, 3% on Pro and Free.
  // It is stored on the session so the purchase keeps the rate it was charged at.
  const platformFeeCents = platformFeeFor(pkg.priceCents, await ownerFeeBps(pkg.website.userId))
  const stripeFeeCents = stripeFeeEstimateFor(pkg.priceCents)
  const origin = new URL(request.url).origin
  const session = await getStripe().checkout.sessions.create({
    mode: 'payment',
    // Shown on Stripe's pay button, so the buyer sees the refund terms before paying.
    custom_text: {
      submit: {
        message:
          'The store owner is the seller. Sales are final unless a listed error happened. Read the refund policy at lumenbuild.net/legal/refund-policy before you pay.',
      },
    },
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
      application_fee_amount: platformFeeCents,
      transfer_data: { destination: pkg.website.stripeAccountId },
      // The owner's account is the merchant of record, so Stripe's processing fee comes out of their balance.
      on_behalf_of: pkg.website.stripeAccountId,
      metadata: { packageId: pkg.id, subdomain: pkg.website.subdomain, minecraftName: mc, platformFeeCents: String(platformFeeCents), stripeFeeCents: String(stripeFeeCents) },
    },
    metadata: { packageId: pkg.id, subdomain: pkg.website.subdomain, minecraftName: mc, platformFeeCents: String(platformFeeCents), stripeFeeCents: String(stripeFeeCents) },
    // Send buyers back to the store page on the platform; it's the one URL we know is live.
    success_url: `${origin}/sites/${encodeURIComponent(pkg.website.subdomain)}?purchase=success`,
    cancel_url: `${origin}/sites/${encodeURIComponent(pkg.website.subdomain)}?purchase=cancelled`,
  })
  if (!session.url) return new NextResponse('Could not start checkout', { status: 500 })
  return NextResponse.redirect(session.url, 303)
}
