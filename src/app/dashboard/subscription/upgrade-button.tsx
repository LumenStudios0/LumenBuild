'use client'

import { useState } from 'react'

export function UpgradeButton({ planId, planName }: { planId: string; planName: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  async function handleClick() {
    setState('sending')
    try {
      const response = await fetch('/api/account/upgrade-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      })
      setState(response.ok ? 'sent' : 'error')
    } catch {
      setState('error')
    }
  }

  if (state === 'sent') {
    return <p className="subscription-upgrade-sent">Request sent - Lumen staff will follow up to apply it manually during beta.</p>
  }

  return (
    <button type="button" className="settings-save-btn" onClick={handleClick} disabled={state === 'sending'}>
      {state === 'sending' ? 'Sending…' : `Request upgrade to ${planName}`}
    </button>
  )
}
