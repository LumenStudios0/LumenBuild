'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AttachmentPicker } from './attachment-picker'
import { TICKET_CATEGORIES, TICKET_CATEGORY_LABELS } from '@/lib/ticket-attachments'

export function NewTicketForm() {
  const router = useRouter()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [category, setCategory] = useState('GENERAL')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await fetch('/api/support/tickets', { method: 'POST', body: new FormData(e.currentTarget) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data.error ?? 'Could not open ticket')
    router.push(`/dashboard/support/${data.ticket.id}`)
  }

  return (
    <form className="ticket-new" onSubmit={submit}>
      <select name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
        {TICKET_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {TICKET_CATEGORY_LABELS[c]}
          </option>
        ))}
      </select>
      <input name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What do you need help with?" maxLength={120} />
      <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxLength={4000} placeholder="Tell us what's happening, what you expected, and what you already tried" />
      <AttachmentPicker disabled={busy} />
      {error && <p className="store-editor-error">{error}</p>}
      <button type="submit" disabled={busy || subject.trim().length < 3 || body.trim().length < 5}>
        {busy ? 'Sending…' : 'Open ticket'}
      </button>
    </form>
  )
}
