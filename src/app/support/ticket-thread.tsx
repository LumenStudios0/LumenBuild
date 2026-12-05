'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AttachmentPicker } from './attachment-picker'

export interface ThreadAttachment {
  id: string
  fileName: string
  mimeType: string
  sizeBytes: number
}

export interface ThreadMessage {
  id: string
  isStaff: boolean
  body: string
  createdAt: string
  attachments: ThreadAttachment[]
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function AttachmentView({ file }: { file: ThreadAttachment }) {
  const isImage = file.mimeType.startsWith('image/')
  return (
    <div className="ticket-attachment">
      {isImage && <img src={`/api/support/attachments/${file.id}?inline=1`} alt={file.fileName} />}
      <a href={`/api/support/attachments/${file.id}`}>
        {file.fileName} <small>({formatSize(file.sizeBytes)})</small>
      </a>
    </div>
  )
}

export function TicketThread({
  ticketId,
  subject,
  status,
  category,
  messages,
  isStaffView,
}: {
  ticketId: string
  subject: string
  status: string
  category: string
  messages: ThreadMessage[]
  isStaffView: boolean
}) {
  const router = useRouter()
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/support/tickets/${ticketId}/messages`, { method: 'POST', body: new FormData(e.currentTarget) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data.error ?? 'Could not send')
    setReply('')
    e.currentTarget.reset()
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
        <span className="store-editor-tag">{category.toLowerCase()}</span>
        <span className="store-editor-tag">{status.replace('_', ' ').toLowerCase()}</span>
      </div>
      <div className="ticket-messages">
        {messages.length === 0 && <p className="settings-section-hint">No messages yet.</p>}
        {messages.map((m) => (
          <div key={m.id} className={`ticket-message${m.isStaff ? ' ticket-message-staff' : ''}`}>
            <small>
              {m.isStaff ? 'Lumen support' : isStaffView ? 'Customer' : 'You'} · {new Date(m.createdAt).toLocaleString()}
            </small>
            {m.body && <p>{m.body}</p>}
            {m.attachments.length > 0 && (
              <div className="ticket-attachments">
                {m.attachments.map((a) => (
                  <AttachmentView key={a.id} file={a} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {status !== 'CLOSED' ? (
        <form className="ticket-reply" onSubmit={send}>
          <textarea
            name="body"
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={3}
            maxLength={4000}
            placeholder="Write a reply, or attach a screenshot or project file"
          />
          <AttachmentPicker disabled={busy} />
          {error && <p className="store-editor-error">{error}</p>}
          <div className="store-editor-actions">
            <button type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send reply'}
            </button>
            <button type="button" disabled={busy} onClick={() => setTicketStatus('CLOSED')}>
              Close ticket
            </button>
          </div>
        </form>
      ) : (
        <div className="store-editor-actions">
          <button type="button" disabled={busy} onClick={() => setTicketStatus('OPEN')}>
            Reopen ticket
          </button>
        </div>
      )}
    </div>
  )
}
