'use client'

import { useState } from 'react'

interface UserState {
  id: string
  name: string | null
  email: string | null
  planName: string
  websiteCount: number
  tokensUsed: number
  disabled: boolean
  isAdmin: boolean
}

export function UserRow({ user }: { user: UserState }) {
  const [disabled, setDisabled] = useState(user.disabled)
  const [busy, setBusy] = useState(false)

  async function toggleDisabled() {
    const nextDisabled = !disabled
    if (nextDisabled && !confirm(`Disable ${user.email ?? user.name ?? 'this user'}? They won't be able to sign in or use AI.`)) return
    setBusy(true)
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ disabled: nextDisabled }),
      })
      if (response.ok) setDisabled(nextDisabled)
    } finally {
      setBusy(false)
    }
  }

  return (
    <tr>
      <td>{user.name ?? user.email ?? user.id.slice(0, 8)}</td>
      <td>{user.planName}</td>
      <td>{user.websiteCount}</td>
      <td>{user.tokensUsed.toLocaleString()}</td>
      <td className={disabled ? 'usage-failed' : 'usage-ok'}>{disabled ? 'Disabled' : 'Active'}</td>
      <td>
        {!user.isAdmin && (
          <button type="button" className="account-delete-btn" onClick={toggleDisabled} disabled={busy}>
            {disabled ? 'Enable' : 'Disable'}
          </button>
        )}
      </td>
    </tr>
  )
}
