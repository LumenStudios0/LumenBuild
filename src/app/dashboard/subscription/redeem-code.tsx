'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

export function RedeemCode() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const res = await fetch('/api/billing/redeem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setMessage({ ok: false, text: data.error ?? 'Could not redeem that code' })
    setCode('')
    setMessage({ ok: true, text: `Trial started: ${data.plan}` })
    router.refresh()
  }

  return (
    <section className="settings-section">
      <h2>Have a trial code?</h2>
      <form className="store-editor-inline" onSubmit={submit}>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter code" maxLength={64} />
        <button type="submit" disabled={busy || code.trim().length < 3}>Redeem</button>
      </form>
      {message && <p className={message.ok ? 'settings-status' : 'store-editor-error'}>{message.text}</p>}
    </section>
  )
}
