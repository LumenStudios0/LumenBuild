'use client'

import { useState } from 'react'
import { loadStripe, type Stripe } from '@stripe/stripe-js'
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from '@stripe/react-stripe-js'

// Starts an embedded Stripe Checkout for one price and shows Stripe's payment form on this page.
// The publishable key comes from our server (not NEXT_PUBLIC_*), so it doesn't have to exist at
// build time.
export function CheckoutPanel({ priceId, label, className = 'settings-save-btn' }: { priceId: string; label: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [stripePromise, setStripePromise] = useState<Promise<Stripe | null> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function start() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceId }),
      })
      const data = await res.json()
      if (!res.ok || !data.clientSecret) throw new Error(data.error ?? 'Could not start checkout')
      setStripePromise(loadStripe(data.publishableKey))
      setClientSecret(data.clientSecret)
      setOpen(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start checkout')
    } finally {
      setLoading(false)
    }
  }

  if (open && clientSecret && stripePromise) {
    return (
      <div className="checkout-panel">
        <button type="button" className="settings-save-btn" onClick={() => setOpen(false)}>
          Close checkout
        </button>
        <EmbeddedCheckoutProvider stripe={stripePromise} options={{ clientSecret }}>
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      </div>
    )
  }

  return (
    <div>
      <button type="button" className={className} onClick={start} disabled={loading}>
        {loading ? 'Loading…' : label}
      </button>
      {error && <p className="settings-section-hint">{error}</p>}
    </div>
  )
}
