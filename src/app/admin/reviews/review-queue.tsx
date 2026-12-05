'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface Row {
  id: string
  name: string
  subdomain: string
  owner: string
  tier: string
  requestedAt: string
  position: number | null
  etaMinutes: number | null
}

export function ReviewQueue({ rows }: { rows: Row[] }) {
  const router = useRouter()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})

  async function decide(id: string, decision: 'APPROVE' | 'REJECT') {
    setBusyId(id)
    setError(null)
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, note: notes[id] ?? null }),
    })
    const data = await res.json().catch(() => ({}))
    setBusyId(null)
    if (!res.ok) return setError(data.error ?? 'Could not save decision')
    router.refresh()
  }

  if (rows.length === 0) return <p className="settings-section-hint">Nothing is waiting for review.</p>

  return (
    <section className="settings-section">
      {error && <p className="store-editor-error">{error}</p>}
      {rows.map((r) => (
        <div key={r.id} className="review-row">
          <div>
            <strong>{r.name}</strong> <small>({r.subdomain})</small>
            <div className="settings-section-hint">
              Owner: {r.owner} · {r.tier} · requested {new Date(r.requestedAt).toLocaleString()} · position {r.position ?? '—'} · about{' '}
              {r.etaMinutes ?? '—'} min
            </div>
          </div>
          <textarea
            placeholder="Note to the owner (required to reject)"
            rows={2}
            value={notes[r.id] ?? ''}
            onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
          />
          <div className="store-editor-actions">
            <a href={`/sites/${r.subdomain}`} target="_blank" rel="noopener">Preview</a>
            <button type="button" disabled={busyId === r.id} onClick={() => decide(r.id, 'APPROVE')}>Approve and publish</button>
            <button type="button" disabled={busyId === r.id} onClick={() => decide(r.id, 'REJECT')}>Reject</button>
          </div>
        </div>
      ))}
    </section>
  )
}
