'use client'

import { useState } from 'react'
import { STORE_PLATFORM_FEE_PERCENT } from '@/lib/store-fees'

// Type a price and see what the owner keeps from one sale. Uses the same 3% fee as the checkout.
export function FeeCalculator() {
  const [value, setValue] = useState('10.00')
  const dollars = Number(value)
  const valid = Number.isFinite(dollars) && dollars >= 0.5
  const grossCents = valid ? Math.round(dollars * 100) : 0
  const feeCents = Math.round((grossCents * STORE_PLATFORM_FEE_PERCENT) / 100)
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
            <dt>LumenBuild platform fee ({STORE_PLATFORM_FEE_PERCENT}%)</dt>
            <dd>−{fmt(feeCents)}</dd>
          </div>
          <div className="money-fee-net">
            <dt>You receive</dt>
            <dd>{fmt(grossCents - feeCents)}</dd>
          </div>
        </dl>
      ) : (
        <p className="money-muted">Enter at least $0.50.</p>
      )}
    </div>
  )
}
