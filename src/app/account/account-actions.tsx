'use client'

import { signOut } from 'next-auth/react'
import { useState } from 'react'

export function AccountActions() {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    const confirmed = confirm(
      'Delete your account? This permanently removes your websites, store packages, and AI usage history. This cannot be undone.',
    )
    if (!confirmed) return
    // Second confirmation for a genuinely irreversible, high-blast-radius action.
    if (!confirm('Are you absolutely sure? Type nothing, just confirm again to permanently delete everything.')) return

    setDeleting(true)
    setError(null)
    try {
      const response = await fetch('/api/account', { method: 'DELETE' })
      if (response.ok) {
        await signOut({ callbackUrl: '/sign-in' })
      } else {
        const body = await response.json().catch(() => ({}))
        setError(body.error || 'Could not delete your account. Please try again.')
        setDeleting(false)
      }
    } catch {
      setError('Network error - please try again.')
      setDeleting(false)
    }
  }

  return (
    <section className="settings-section">
      <h2>Account actions</h2>
      <div className="account-actions-row">
        <button type="button" className="settings-save-btn" onClick={() => signOut({ callbackUrl: '/sign-in' })}>
          Sign out
        </button>
        <button type="button" className="account-delete-btn" onClick={handleDelete} disabled={deleting}>
          {deleting ? 'Deleting…' : 'Delete account'}
        </button>
      </div>
      {error && <p className="builder-publish-error">{error}</p>}
    </section>
  )
}
