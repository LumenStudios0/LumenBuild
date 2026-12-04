'use client'

import { useState } from 'react'
import { CUSTOM_CREDIT_MIN_CENTS, CUSTOM_CREDIT_RATE_CENTS_PER_CREDIT, creditsForCustomAmountCents } from '@/lib/credit-packages'

const MIN_DOLLARS = CUSTOM_CREDIT_MIN_CENTS / 100

export function CustomCreditAmount() {
  const [dollars, setDollars] = useState(MIN_DOLLARS.toString())
  const amountCents = Math.round((Number(dollars) || 0) * 100)
  const belowMinimum = amountCents < CUSTOM_CREDIT_MIN_CENTS
  const credits = creditsForCustomAmountCents(Math.max(amountCents, 0))

  return (
    <div className="credit-package-card credit-package-custom">
      <h3>Custom amount</h3>
      <div className="settings-field">
        <label htmlFor="custom-credit-dollars">Amount (USD)</label>
        <input
          id="custom-credit-dollars"
          type="number"
          min={MIN_DOLLARS}
          step="1"
          value={dollars}
          onChange={(e) => setDollars(e.target.value)}
        />
      </div>
      <p className="credit-package-amount">
        {belowMinimum ? `$${MIN_DOLLARS} minimum` : `≈ ${credits.toLocaleString()} credits`}
      </p>
      <p className="settings-section-hint">${(CUSTOM_CREDIT_RATE_CENTS_PER_CREDIT / 100).toFixed(2)}/credit, ${MIN_DOLLARS} minimum.</p>
      <button
        type="button"
        className="settings-save-btn"
        disabled={belowMinimum}
        onClick={() => window.alert('This feature is still being worked on, try again soon.')}
      >
        Buy credits
      </button>
    </div>
  )
}
