'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

export function NewTicketForm() {
  const router = useRouter()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await fetch('/api/support/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject, body }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data.error ?? 'Could not open ticket')
    setSubject('')
    setBody('')
    router.push(`/dashboard/support/${data.ticket.id}`)
  }

  return (
    <form className="ticket-new" onSubmit={submit}>
      <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What do you need help with?" maxLength={120} />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={4000} placeholder="Tell us more" />
      {error && <p className="store-editor-error">{error}</p>}
      <button type="submit" disabled={busy || subject.trim().length < 3 || body.trim().length < 5}>Open ticket</button>
    </form>
  )
}
