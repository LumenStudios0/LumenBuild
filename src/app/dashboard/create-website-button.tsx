'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export function CreateWebsiteButton({ disabled }: { disabled: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [open, setOpen] = useState(false)

  async function handleCreate() {
    if (!name.trim()) return
    setBusy(true)
    const response = await fetch('/api/websites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim() }),
    })
    setBusy(false)
    if (response.ok) {
      const { website } = await response.json()
      router.push(`/builder/${website.id}`)
    } else {
      const { error } = await response.json().catch(() => ({ error: 'Could not create website.' }))
      alert(error)
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="create-website-btn"
        disabled={disabled}
        title={disabled ? "You've reached your plan's website limit - upgrade to create more." : undefined}
        onClick={() => setOpen(true)}
      >
        + Create Website
      </button>
    )
  }

  return (
    <div className="create-website-inline">
      <input
        autoFocus
        value={name}
        placeholder="Website name, e.g. SkyWars Network"
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && handleCreate()}
      />
      <button type="button" disabled={busy || !name.trim()} onClick={handleCreate}>
        {busy ? 'Creating…' : 'Create'}
      </button>
      <button type="button" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </div>
  )
}
