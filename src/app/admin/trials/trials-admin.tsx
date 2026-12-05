'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

interface Plan {
  id: string
  name: string
}
interface Code {
  id: string
  code: string
  plan: string
  days: number
  uses: number
  maxUses: number
  active: boolean
  expiresAt: string | null
}

export function TrialsAdmin({ plans, codes }: { plans: Plan[]; codes: Code[] }) {
  const router = useRouter()
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(url: string, init: RequestInit, okText: string) {
    setBusy(true)
    setMessage(null)
    const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json' } })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setMessage({ ok: false, text: data.error ?? 'Something went wrong' })
    setMessage({ ok: true, text: okText })
    router.refresh()
    return true
  }

  async function createCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const done = await run(
      '/api/admin/trials',
      {
        method: 'POST',
        body: JSON.stringify({
          code: String(f.get('code') ?? ''),
          planId: String(f.get('planId') ?? ''),
          days: Number(f.get('days') ?? 0),
          maxUses: Number(f.get('maxUses') ?? 1),
          expiresAt: String(f.get('expiresAt') ?? '') || null,
        }),
      },
      'Code created',
    )
    if (done) e.currentTarget.reset()
  }

  async function grant(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const done = await run(
      '/api/admin/trials/grant',
      {
        method: 'POST',
        body: JSON.stringify({ email: String(f.get('email') ?? ''), planId: String(f.get('planId') ?? ''), days: Number(f.get('days') ?? 0) }),
      },
      'Trial granted',
    )
    if (done) e.currentTarget.reset()
  }

  return (
    <>
      {message && <p className={message.ok ? 'settings-status' : 'store-editor-error'}>{message.text}</p>}

      <section className="settings-section">
        <h2>Create a trial code</h2>
        <form className="store-editor-form" onSubmit={createCode}>
          <input name="code" placeholder="CODE (e.g. WELCOME14)" maxLength={32} required />
          <select name="planId" required>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input name="days" type="number" min={1} max={365} placeholder="Trial days" required />
          <input name="maxUses" type="number" min={1} defaultValue={1} placeholder="Max uses" required />
          <input name="expiresAt" type="date" title="Code stops working after this date (optional)" />
          <button type="submit" disabled={busy}>Create code</button>
        </form>
      </section>

      <section className="settings-section">
        <h2>Grant a trial to an account</h2>
        <form className="store-editor-form" onSubmit={grant}>
          <input name="email" type="email" placeholder="Customer's email" required />
          <select name="planId" required>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input name="days" type="number" min={1} max={365} placeholder="Trial days" required />
          <button type="submit" disabled={busy}>Grant trial</button>
        </form>
      </section>

      <section className="settings-section">
        <h2>Codes</h2>
        {codes.length === 0 && <p className="settings-section-hint">No codes yet.</p>}
        {codes.map((c) => (
          <div key={c.id} className="store-editor-row">
            <div className="store-editor-info">
              <strong>{c.code}</strong>
              <small>
                {c.plan} · {c.days} days · used {c.uses}/{c.maxUses}
                {c.expiresAt ? ` · expires ${c.expiresAt.slice(0, 10)}` : ''}
              </small>
            </div>
            <span className="store-editor-tag">{c.active ? 'Active' : 'Off'}</span>
            <div className="store-editor-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => run(`/api/admin/trials/${c.id}`, { method: 'PATCH', body: JSON.stringify({ active: !c.active }) }, 'Updated')}
              >
                {c.active ? 'Turn off' : 'Turn on'}
              </button>
            </div>
          </div>
        ))}
      </section>
    </>
  )
}
