'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export interface ThreadMessage {
  id: string
  isStaff: boolean
  body: string
  createdAt: string
}

export function TicketThread({
  ticketId,
  subject,
  status,
  messages,
  isStaffView,
}: {
  ticketId: string
  subject: string
  status: string
  messages: ThreadMessage[]
  isStaffView: boolean
}) {
  const router = useRouter()
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send() {
    if (!reply.trim()) return
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/support/tickets/${ticketId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: reply }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data.error ?? 'Could not send')
    setReply('')
    router.refresh()
  }

  async function setTicketStatus(next: 'OPEN' | 'CLOSED') {
    setBusy(true)
    await fetch(`/api/support/tickets/${ticketId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: next }),
    })
    setBusy(false)
    router.refresh()
  }

  return (
    <div className="ticket-thread">
      <div className="ticket-thread-head">
        <h2>{subject}</h2>
        <span className="store-editor-tag">{status.replace('_', ' ').toLowerCase()}</span>
      </div>
      <div className="ticket-messages">
        {messages.map((m) => (
          <div key={m.id} className={`ticket-message${m.isStaff ? ' ticket-message-staff' : ''}`}>
            <small>
              {m.isStaff ? 'Lumen support' : 'You'} · {new Date(m.createdAt).toLocaleString()}
            </small>
            <p>{m.body}</p>
          </div>
        ))}
      </div>
      {status !== 'CLOSED' ? (
        <div className="ticket-reply">
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} maxLength={4000} placeholder="Write a reply" />
          {error && <p className="store-editor-error">{error}</p>}
          <div className="store-editor-actions">
            <button type="button" disabled={busy || !reply.trim()} onClick={send}>Send reply</button>
            <button type="button" disabled={busy} onClick={() => setTicketStatus('CLOSED')}>
              {isStaffView ? 'Close ticket' : 'Close ticket'}
            </button>
          </div>
        </div>
      ) : (
        <div className="store-editor-actions">
          <button type="button" disabled={busy} onClick={() => setTicketStatus('OPEN')}>Reopen ticket</button>
        </div>
      )}
    </div>
  )
}
