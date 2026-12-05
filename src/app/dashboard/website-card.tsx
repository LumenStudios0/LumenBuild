'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { Website } from '@prisma/client'

export function WebsiteCard({ website }: { website: Website }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(website.name)

  async function handleDelete() {
    if (!confirm(`Delete "${website.name}"? This cannot be undone.`)) return
    setBusy(true)
    const response = await fetch(`/api/websites/${website.id}`, { method: 'DELETE' })
    setBusy(false)
    if (response.ok) router.refresh()
    else alert('Could not delete this website. Please try again.')
  }

  async function handleDuplicate() {
    setBusy(true)
    const response = await fetch(`/api/websites/${website.id}/duplicate`, { method: 'POST' })
    setBusy(false)
    if (response.ok) router.refresh()
    else alert('Could not duplicate this website. Please try again.')
  }

  async function handleRename() {
    const trimmed = name.trim()
    if (!trimmed || trimmed === website.name) {
      setRenaming(false)
      setName(website.name)
      return
    }
    setBusy(true)
    const response = await fetch(`/api/websites/${website.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmed }),
    })
    setBusy(false)
    setRenaming(false)
    if (response.ok) router.refresh()
    else {
      alert('Could not rename this website. Please try again.')
      setName(website.name)
    }
  }

  return (
    <article className="website-card">
      <div className="website-card-thumb">
        {website.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={website.thumbnailUrl} alt="" />
        ) : (
          <div className="website-card-thumb-placeholder" />
        )}
      </div>
      <div className="website-card-body">
        {renaming ? (
          <input
            autoFocus
            className="website-card-rename-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleRename()
              if (e.key === 'Escape') {
                setRenaming(false)
                setName(website.name)
              }
            }}
            onBlur={handleRename}
          />
        ) : (
          <h3 onDoubleClick={() => setRenaming(true)}>{website.name}</h3>
        )}
        <p className="website-card-status">
          <span className={`status-dot status-${website.status.toLowerCase()}`} />
          {website.published ? 'Published' : website.status === 'DRAFT' ? 'Draft' : website.status}
          {' · '}
          Edited {new Date(website.updatedAt).toLocaleDateString()}
        </p>
        {website.published && (
          <a href={`/sites/${website.subdomain}`} target="_blank" rel="noopener" className="website-card-live-link">
            /sites/{website.subdomain} ↗
          </a>
        )}
        <div className="website-card-actions">
          <Link href={`/builder/${website.id}`} className="website-card-open-btn">
            Open editor
          </Link>
          <button type="button" disabled={busy} onClick={() => setRenaming(true)}>
            Rename
          </button>
          <button type="button" disabled={busy} onClick={handleDuplicate}>
            Duplicate
          </button>
          <Link href={`/dashboard/${website.id}/settings`}>Settings</Link>
          <Link href={`/dashboard/${website.id}/store`}>Shop</Link>
          <Link href={`/dashboard/${website.id}/revenue`}>Revenue</Link>
          <Link href={`/dashboard/${website.id}/wallet`}>Wallet</Link>
          <button type="button" disabled={busy} className="website-card-delete-btn" onClick={handleDelete}>
            Delete
          </button>
        </div>
      </div>
    </article>
  )
}
