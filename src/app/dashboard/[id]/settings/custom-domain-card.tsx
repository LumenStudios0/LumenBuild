'use client'

import { useState } from 'react'
import Link from 'next/link'

export interface CustomDomainState {
  domain: string
  verified: boolean
  verificationToken: string
}

// Shown on every website's Settings page. Gated by the owner's plan (customDomainAllowed on
// their SubscriptionPlan row); everything below only renders once that's true.
export function CustomDomainCard({
  websiteId,
  allowed,
  initial,
}: {
  websiteId: string
  allowed: boolean
  initial: CustomDomainState | null
}) {
  const [domainState, setDomainState] = useState(initial)
  const [input, setInput] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'verifying' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function connect() {
    setStatus('saving')
    setError(null)
    try {
      const response = await fetch(`/api/websites/${websiteId}/custom-domain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: input }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        setError(data?.error ?? 'Could not connect that domain.')
        setStatus('error')
        return
      }
      setDomainState({ domain: input.trim().toLowerCase(), verified: false, verificationToken: data?.token ?? '' })
      setInput('')
      setStatus('idle')
    } catch {
      setError('Could not connect that domain.')
      setStatus('error')
    }
  }

  async function verify() {
    setStatus('verifying')
    setError(null)
    try {
      const response = await fetch(`/api/websites/${websiteId}/custom-domain/verify`, { method: 'POST' })
      const data = await response.json().catch(() => null)
      if (data?.verified && domainState) {
        setDomainState({ ...domainState, verified: true })
      } else {
        setError("Couldn't find that TXT record yet. DNS changes can take a while to spread - try again in a few minutes.")
      }
    } catch {
      setError('Could not check DNS right now.')
    } finally {
      setStatus('idle')
    }
  }

  async function remove() {
    setStatus('saving')
    await fetch(`/api/websites/${websiteId}/custom-domain`, { method: 'DELETE' }).catch(() => null)
    setDomainState(null)
    setStatus('idle')
  }

  if (!allowed) {
    return (
      <div className="settings-section">
        <h2>Custom domain</h2>
        <p className="settings-section-hint">
          Connect your own domain, like store.yourserver.com, instead of a lumenbuild.net address. This is available on
          Pro, Ultimate and Ultra. <Link href="/dashboard/subscription">Upgrade your plan</Link> to turn it on.
        </p>
      </div>
    )
  }

  return (
    <div className="settings-section">
      <h2>Custom domain</h2>
      {!domainState && (
        <>
          <p className="settings-section-hint">Point a domain you own at this site, like store.yourserver.com.</p>
          <div className="settings-field">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="store.yourserver.com"
              disabled={status === 'saving'}
            />
          </div>
          <button type="button" className="settings-save-btn" onClick={connect} disabled={status === 'saving' || !input.trim()}>
            Connect domain
          </button>
        </>
      )}

      {domainState && !domainState.verified && (
        <>
          <p className="settings-domain-name">{domainState.domain}</p>
          <p className="settings-status settings-status-pending">Not verified yet</p>
          <p className="settings-section-hint">Add these two DNS records at wherever you manage {domainState.domain}, then verify:</p>
          <table className="settings-dns-table">
            <tbody>
              <tr>
                <td>Type</td>
                <td>Name</td>
                <td>Value</td>
              </tr>
              <tr>
                <td>TXT</td>
                <td>_lumenbuild-verify</td>
                <td className="settings-dns-value">{domainState.verificationToken}</td>
              </tr>
              <tr>
                <td>CNAME</td>
                <td>{domainState.domain.split('.')[0]}</td>
                <td className="settings-dns-value">lumenbuild.net</td>
              </tr>
            </tbody>
          </table>
          <p className="settings-section-hint">
            For a root domain (no subdomain), use your DNS provider&apos;s ALIAS, ANAME or A record pointing at LumenBuild
            instead of CNAME - your provider&apos;s help page will say which one it supports.
          </p>
          <div className="settings-domain-actions">
            <button type="button" className="settings-save-btn" onClick={verify} disabled={status === 'verifying'}>
              {status === 'verifying' ? 'Checking…' : 'Verify'}
            </button>
            <button type="button" className="settings-remove-btn" onClick={remove} disabled={status === 'saving'}>
              Remove
            </button>
          </div>
        </>
      )}

      {domainState?.verified && (
        <>
          <p className="settings-domain-name">{domainState.domain}</p>
          <p className="settings-status">Verified ✓</p>
          <p className="settings-section-hint">
            Your site will start loading at this domain once DNS has finished spreading, usually within a few minutes to a
            few hours.
          </p>
          <button type="button" className="settings-remove-btn" onClick={remove} disabled={status === 'saving'}>
            Remove
          </button>
        </>
      )}

      {error && <p className="settings-status settings-status-error">{error}</p>}
    </div>
  )
}
