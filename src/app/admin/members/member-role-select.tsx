'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { STAFF_ROLES, STAFF_ROLE_LABELS, type StaffRoleKey } from '@/lib/staff'

export function MemberRoleSelect({ userId, current }: { userId: string; current: StaffRoleKey | null }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function change(value: string) {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/admin/members/${userId}/staff-role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: value || null }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(data.error ?? 'Could not change role')
      return
    }
    router.refresh()
  }

  return (
    <>
      <select defaultValue={current ?? ''} disabled={busy} onChange={(e) => change(e.target.value)}>
        <option value="">Not staff</option>
        {STAFF_ROLES.map((r) => (
          <option key={r} value={r}>
            {STAFF_ROLE_LABELS[r]}
          </option>
        ))}
      </select>
      {error && <small className="store-editor-error">{error}</small>}
    </>
  )
}
