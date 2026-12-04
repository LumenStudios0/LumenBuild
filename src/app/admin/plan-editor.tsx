'use client'

import { useState } from 'react'

interface PlanState {
  id: string
  name: string
  priceCentsMonthly: number
  monthlyTokens: number
  tokenRefillHours: number
  maxWebsites: number
  active: boolean
}

export function PlanEditor({ plan }: { plan: PlanState }) {
  const [values, setValues] = useState(plan)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  async function save() {
    setStatus('saving')
    try {
      const response = await fetch(`/api/admin/plans/${plan.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceCentsMonthly: values.priceCentsMonthly,
          monthlyTokens: values.monthlyTokens,
          tokenRefillHours: values.tokenRefillHours,
          maxWebsites: values.maxWebsites,
          active: values.active,
        }),
      })
      setStatus(response.ok ? 'saved' : 'error')
    } catch {
      setStatus('error')
    }
  }

  return (
    <div className="admin-plan-card">
      <h3>{values.name}</h3>
      <div className="settings-field">
        <label>Price (cents/month)</label>
        <input
          type="number"
          value={values.priceCentsMonthly}
          onChange={(e) => setValues({ ...values, priceCentsMonthly: Number(e.target.value || 0) })}
        />
      </div>
      <div className="settings-field">
        <label>Monthly AI tokens</label>
        <input
          type="number"
          value={values.monthlyTokens}
          onChange={(e) => setValues({ ...values, monthlyTokens: Number(e.target.value || 0) })}
        />
      </div>
      <div className="settings-field">
        <label>Token refill interval (hours)</label>
        <input
          type="number"
          value={values.tokenRefillHours}
          onChange={(e) => setValues({ ...values, tokenRefillHours: Number(e.target.value || 1) })}
        />
      </div>
      <div className="settings-field">
        <label>Max websites</label>
        <input
          type="number"
          value={values.maxWebsites}
          onChange={(e) => setValues({ ...values, maxWebsites: Number(e.target.value || 0) })}
        />
      </div>
      <label className="admin-plan-active">
        <input type="checkbox" checked={values.active} onChange={(e) => setValues({ ...values, active: e.target.checked })} />
        Active
      </label>
      <button type="button" className="settings-save-btn" onClick={save} disabled={status === 'saving'}>
        Save
      </button>
      {status === 'saved' && <span className="settings-status">Saved ✓</span>}
      {status === 'error' && <span className="settings-status">Couldn&apos;t save</span>}
    </div>
  )
}
