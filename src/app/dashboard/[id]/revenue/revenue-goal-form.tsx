'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

export function RevenueGoalForm({ websiteId, currentCents }: { websiteId: string; currentCents: number | null }) {
  const router = useRouter()
  const [value, setValue] = useState(currentCents ? String(Math.round(currentCents / 100)) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(goalCents: number | null) {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/websites/${websiteId}/revenue-goal`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goalCents }),
    })
    setBusy(false)
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      return setError(data.error ?? 'Could not save the goal')
    }
    router.refresh()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const dollars = Number(value.trim())
    if (!Number.isInteger(dollars) || dollars < 1) return setError('Enter a whole-dollar goal, for example 500')
    save(dollars * 100)
  }

  return (
    <form className="money-goal-form" onSubmit={submit}>
      <label>
        <span>Monthly net goal (USD)</span>
        <span className="money-money">
          <b>$</b>
          <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="numeric" placeholder="500" />
        </span>
      </label>
      <div className="money-goal-actions">
        <button type="submit" disabled={busy} className="money-primary">
          {currentCents ? 'Update goal' : 'Set goal'}
        </button>
        {currentCents !== null && (
          <button type="button" disabled={busy} onClick={() => save(null)}>
            Remove
          </button>
        )}
      </div>
      {error && <p className="money-error" role="alert">{error}</p>}
    </form>
  )
}
