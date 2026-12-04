'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { Website } from '@prisma/client'

export function WebsiteCard({ website }: { website: Website }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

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
        <h3>{website.name}</h3>
        <p className="website-card-status">
          <span className={`status-dot status-${website.status.toLowerCase()}`} />
          {website.published ? 'Published' : website.status === 'DRAFT' ? 'Draft' : website.status}
          {' · '}
          Edited {new Date(website.updatedAt).toLocaleDateString()}
        </p>
        <div className="website-card-actions">
          <Link href={`/builder/${website.id}`} className="website-card-open-btn">
            Open editor
          </Link>
          <button type="button" disabled={busy} onClick={handleDuplicate}>
            Duplicate
          </button>
          <Link href={`/dashboard/${website.id}/settings`}>Settings</Link>
          <button type="button" disabled={busy} className="website-card-delete-btn" onClick={handleDelete}>
            Delete
          </button>
        </div>
      </div>
    </article>
  )
}
