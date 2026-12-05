'use client'

import { useState } from 'react'
import { feePercentLabel, platformFeeFor, stripeFeeEstimateFor } from '@/lib/store-fees'

// Type a price and see what the owner keeps from one sale. feeBps is the owner's plan rate, the same one checkout uses.
// The owner's account pays Stripe's card fee, so it is taken off too (estimated at the standard US card rate).
export function FeeCalculator({ feeBps }: { feeBps: number }) {
  const [value, setValue] = useState('10.00')
  const dollars = Number(value)
  const valid = Number.isFinite(dollars) && dollars >= 0.5
  const grossCents = valid ? Math.round(dollars * 100) : 0
  const platformCents = platformFeeFor(grossCents, feeBps)
  const stripeCents = stripeFeeEstimateFor(grossCents)
  const fmt = (cents: number) => `$${(cents / 100).toFixed(2)}`

  return (
    <div className="money-fee">
      <label>
        <span>Package price</span>
        <span className="money-money">
          <b>$</b>
          <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" />
        </span>
      </label>
      {valid ? (
        <dl>
          <div>
            <dt>Buyer pays</dt>
            <dd>{fmt(grossCents)}</dd>
          </div>
          <div>
            <dt>LumenBuild platform fee ({feePercentLabel(feeBps)})</dt>
            <dd>−{fmt(platformCents)}</dd>
          </div>
          <div>
            <dt>Stripe card fee (estimate)</dt>
            <dd>−{fmt(stripeCents)}</dd>
          </div>
          <div className="money-fee-net">
            <dt>You receive</dt>
            <dd>{fmt(grossCents - platformCents - stripeCents)}</dd>
          </div>
        </dl>
      ) : (
        <p className="money-muted">Enter at least $0.50.</p>
      )}
    </div>
  )
}
