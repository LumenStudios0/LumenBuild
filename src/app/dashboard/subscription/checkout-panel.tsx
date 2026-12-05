'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadStripe, type Stripe } from '@stripe/stripe-js'
import { EmbeddedCheckoutProvider, EmbeddedCheckout } from '@stripe/react-stripe-js'

export type BuyOption = { priceId: string; label: string }

// "Buy now" opens a centered modal with a billing-period dropdown and Stripe's embedded form.
// The publishable key comes from the server, so it doesn't need to exist at build time.
export function CheckoutPanel({ planName, options }: { planName: string; options: BuyOption[] }) {
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [stripePromise, setStripePromise] = useState<Promise<Stripe | null> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open])

  async function load(i: number) {
    setLoading(true)
    setError(null)
    setClientSecret(null)
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceId: options[i].priceId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.clientSecret) {
        throw new Error(data.error ?? `Checkout failed (${res.status}). Please try again.`)
      }
      if (!stripePromise) setStripePromise(loadStripe(data.publishableKey))
      setClientSecret(data.clientSecret)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  function buyNow() {
    setOpen(true)
    setIndex(0)
    load(0)
  }

  function changePeriod(i: number) {
    setIndex(i)
    load(i)
  }

  function close() {
    setOpen(false)
    setClientSecret(null)
    setError(null)
  }

  const modal = (
    <div className="checkout-overlay" onClick={close}>
      <div className="checkout-modal" role="dialog" aria-modal="true" aria-label={`Subscribe to ${planName}`} onClick={(e) => e.stopPropagation()}>
        <div className="checkout-modal-header">
          <div>
            <p className="checkout-modal-eyebrow">Subscribe</p>
            <h3>{planName}</h3>
          </div>
          <button type="button" className="checkout-close" onClick={close} aria-label="Close">
            ×
          </button>
        </div>

        {options.length > 1 && (
          <label className="checkout-period">
            <span>Billing period</span>
            <select value={index} onChange={(e) => changePeriod(Number(e.target.value))} disabled={loading}>
              {options.map((o, i) => (
                <option key={o.priceId} value={i}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {loading && <p className="checkout-status">Loading secure checkout…</p>}
        {error && (
          <div className="checkout-error">
            <p>{error}</p>
            <button type="button" className="settings-save-btn" onClick={() => load(index)}>
              Try again
            </button>
          </div>
        )}

        {clientSecret && stripePromise && (
          <div className="checkout-stripe">
            <EmbeddedCheckoutProvider key={clientSecret} stripe={stripePromise} options={{ clientSecret }}>
              <EmbeddedCheckout />
            </EmbeddedCheckoutProvider>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <>
      <button type="button" className="buy-now-btn" onClick={buyNow}>
        Buy now
      </button>
      {open && mounted && createPortal(modal, document.body)}
    </>
  )
}
