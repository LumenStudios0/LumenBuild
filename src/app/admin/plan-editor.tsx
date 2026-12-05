'use client'

import { useState } from 'react'
import { MODEL_ORDER, AI_MODELS } from '@/lib/ai/models'

interface PlanState {
  id: string
  name: string
  priceCentsMonthly: number
  monthlyCredits: number
  tokenRefillHours: number
  allowedModels: string[]
  maxWebsites: number
  customDomainAllowed: boolean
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
          monthlyCredits: values.monthlyCredits,
          tokenRefillHours: values.tokenRefillHours,
          allowedModels: values.allowedModels,
          maxWebsites: values.maxWebsites,
          customDomainAllowed: values.customDomainAllowed,
          active: values.active,
        }),
      })
      setStatus(response.ok ? 'saved' : 'error')
    } catch {
      setStatus('error')
    }
  }

  function toggleModel(key: string) {
    setValues((v) => ({
      ...v,
      allowedModels: v.allowedModels.includes(key)
        ? v.allowedModels.filter((m) => m !== key)
        : [...v.allowedModels, key],
    }))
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
        <label>Monthly AI credits</label>
        <input
          type="number"
          value={values.monthlyCredits}
          onChange={(e) => setValues({ ...values, monthlyCredits: Number(e.target.value || 0) })}
        />
      </div>
      <div className="settings-field">
        <label>Credit refill interval (hours)</label>
        <input
          type="number"
          value={values.tokenRefillHours}
          onChange={(e) => setValues({ ...values, tokenRefillHours: Number(e.target.value || 1) })}
        />
      </div>
      <div className="settings-field">
        <label>AI models available on this plan</label>
        <div className="admin-plan-models">
          {MODEL_ORDER.map((key) => (
            <label key={key} className="admin-plan-model-toggle">
              <input
                type="checkbox"
                checked={values.allowedModels.includes(key)}
                onChange={() => toggleModel(key)}
              />
              {AI_MODELS[key].label}
            </label>
          ))}
        </div>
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
        <input
          type="checkbox"
          checked={values.customDomainAllowed}
          onChange={(e) => setValues({ ...values, customDomainAllowed: e.target.checked })}
        />
        Owners on this plan can connect a custom domain
      </label>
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
