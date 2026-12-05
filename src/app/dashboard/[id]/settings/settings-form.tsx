'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CustomDomainCard, type CustomDomainState } from './custom-domain-card'

interface ServerInfoState {
  serverName: string
  javaIp: string
  bedrockIp: string
  port: number | null
  version: string
  serverType: string
  description: string
  discordInvite: string
  votingLinks: Array<{ siteName: string; url: string }>
  staff: Array<{ name: string; role: string; imageUrl?: string }>
}

interface StorePackageState {
  id: string
  name: string
  description: string
  priceCents: number
  category: string
  featured: boolean
}

function SaveStatus({ status }: { status: 'idle' | 'saving' | 'saved' | 'error' }) {
  if (status === 'saving') return <span className="settings-status">Saving…</span>
  if (status === 'saved') return <span className="settings-status">Saved ✓</span>
  if (status === 'error') return <span className="settings-status">Couldn&apos;t save - try again</span>
  return null
}

export function SettingsForm({
  websiteId,
  websiteName,
  customDomainAllowed,
  customDomain,
  serverInfo,
  tebexStoreUrl,
  storePackages,
}: {
  websiteId: string
  websiteName: string
  customDomainAllowed: boolean
  customDomain: CustomDomainState | null
  serverInfo: ServerInfoState | null
  tebexStoreUrl: string
  storePackages: StorePackageState[]
}) {
  const [info, setInfo] = useState<ServerInfoState>(
    serverInfo ?? {
      serverName: '',
      javaIp: '',
      bedrockIp: '',
      port: null,
      version: '',
      serverType: '',
      description: '',
      discordInvite: '',
      votingLinks: [],
      staff: [],
    },
  )
  const [infoStatus, setInfoStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const [storeUrl, setStoreUrl] = useState(tebexStoreUrl)
  const [storeUrlStatus, setStoreUrlStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const [packages, setPackages] = useState<StorePackageState[]>(storePackages)
  const [packageStatus, setPackageStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  async function saveServerInfo() {
    setInfoStatus('saving')
    try {
      const response = await fetch(`/api/websites/${websiteId}/server-info`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...info,
          discordInvite: info.discordInvite || null,
          votingLinks: info.votingLinks.filter((link) => link.siteName && link.url),
          staff: info.staff.filter((member) => member.name && member.role),
        }),
      })
      setInfoStatus(response.ok ? 'saved' : 'error')
    } catch {
      setInfoStatus('error')
    }
  }

  async function saveTebex() {
    setStoreUrlStatus('saving')
    try {
      if (!storeUrl.trim()) {
        await fetch(`/api/websites/${websiteId}/tebex`, { method: 'DELETE' })
        setStoreUrlStatus('saved')
        return
      }
      const response = await fetch(`/api/websites/${websiteId}/tebex`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeUrl: storeUrl.trim() }),
      })
      setStoreUrlStatus(response.ok ? 'saved' : 'error')
    } catch {
      setStoreUrlStatus('error')
    }
  }

  async function addPackage() {
    setPackageStatus('saving')
    try {
      const response = await fetch(`/api/websites/${websiteId}/store-packages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'New Package', priceCents: 500 }),
      })
      const body = await response.json()
      if (response.ok) {
        setPackages((prev) => [
          ...prev,
          { id: body.package.id, name: body.package.name, description: '', priceCents: body.package.priceCents, category: '', featured: false },
        ])
        setPackageStatus('idle')
      } else {
        setPackageStatus('error')
      }
    } catch {
      setPackageStatus('error')
    }
  }

  async function updatePackage(id: string, patch: Partial<StorePackageState>) {
    setPackages((prev) => prev.map((pkg) => (pkg.id === id ? { ...pkg, ...patch } : pkg)))
  }

  async function savePackage(id: string) {
    const pkg = packages.find((p) => p.id === id)
    if (!pkg) return
    setPackageStatus('saving')
    try {
      const response = await fetch(`/api/websites/${websiteId}/store-packages/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pkg.name,
          description: pkg.description || null,
          priceCents: pkg.priceCents,
          category: pkg.category || null,
          featured: pkg.featured,
        }),
      })
      setPackageStatus(response.ok ? 'saved' : 'error')
    } catch {
      setPackageStatus('error')
    }
  }

  async function deletePackage(id: string) {
    if (!confirm('Remove this package?')) return
    await fetch(`/api/websites/${websiteId}/store-packages/${id}`, { method: 'DELETE' })
    setPackages((prev) => prev.filter((pkg) => pkg.id !== id))
  }

  return (
    <div className="settings-page">
      <Link href="/dashboard" className="settings-back">
        ← Dashboard
      </Link>
      <h1>{websiteName} - Settings</h1>

      <CustomDomainCard websiteId={websiteId} allowed={customDomainAllowed} initial={customDomain} />

      <section className="settings-section">
        <h2>Server Details</h2>
        <p className="settings-section-hint">
          Used throughout your site (hero, server status, footer). Nothing here is invented by the AI - only what you enter.
        </p>
        <div className="settings-row">
          <div className="settings-field">
            <label>Server name</label>
            <input value={info.serverName} onChange={(e) => setInfo({ ...info, serverName: e.target.value })} />
          </div>
          <div className="settings-field">
            <label>Server type</label>
            <input
              value={info.serverType}
              onChange={(e) => setInfo({ ...info, serverType: e.target.value })}
              placeholder="Survival, Skyblock, Factions…"
            />
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-field">
            <label>Java IP</label>
            <input value={info.javaIp} onChange={(e) => setInfo({ ...info, javaIp: e.target.value })} placeholder="play.example.com" />
          </div>
          <div className="settings-field">
            <label>Bedrock IP</label>
            <input value={info.bedrockIp} onChange={(e) => setInfo({ ...info, bedrockIp: e.target.value })} />
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-field">
            <label>Version</label>
            <input value={info.version} onChange={(e) => setInfo({ ...info, version: e.target.value })} placeholder="1.21.x" />
          </div>
          <div className="settings-field">
            <label>Discord invite</label>
            <input value={info.discordInvite} onChange={(e) => setInfo({ ...info, discordInvite: e.target.value })} placeholder="https://discord.gg/…" />
          </div>
        </div>
        <div className="settings-field">
          <label>Description</label>
          <textarea rows={3} value={info.description} onChange={(e) => setInfo({ ...info, description: e.target.value })} />
        </div>
        <button type="button" className="settings-save-btn" onClick={saveServerInfo} disabled={infoStatus === 'saving'}>
          Save server details
        </button>
        <SaveStatus status={infoStatus} />
      </section>

      <section className="settings-section">
        <h2>Tebex Store</h2>
        <p className="settings-section-hint">
          Enter your existing Tebex store URL (spec Step 15 - beta supports existing Tebex stores; this links customers to your
          real checkout, it does not process payments itself).
        </p>
        <div className="settings-field">
          <label>Tebex store URL</label>
          <input value={storeUrl} onChange={(e) => setStoreUrl(e.target.value)} placeholder="https://yourserver.tebex.io" />
        </div>
        <button type="button" className="settings-save-btn" onClick={saveTebex} disabled={storeUrlStatus === 'saving'}>
          Save Tebex store
        </button>
        <SaveStatus status={storeUrlStatus} />
      </section>

      <section className="settings-section">
        <h2>Store Packages</h2>
        <p className="settings-section-hint">
          Shown on your site&apos;s Store section. Price is in whole dollars.
        </p>
        <div className="settings-pkg-list">
          {packages.map((pkg) => (
            <div key={pkg.id} className="settings-pkg-row">
              <input value={pkg.name} onChange={(e) => updatePackage(pkg.id, { name: e.target.value })} placeholder="Package name" />
              <input value={pkg.category} onChange={(e) => updatePackage(pkg.id, { category: e.target.value })} placeholder="Category" />
              <input
                type="number"
                min={0}
                step={0.01}
                value={(pkg.priceCents / 100).toFixed(2)}
                onChange={(e) => updatePackage(pkg.id, { priceCents: Math.round(Number(e.target.value || 0) * 100) })}
              />
              <button type="button" className="settings-save-btn" onClick={() => savePackage(pkg.id)}>
                Save
              </button>
              <button type="button" className="settings-pkg-delete" onClick={() => deletePackage(pkg.id)}>
                Remove
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="settings-add-pkg-btn" onClick={addPackage}>
          + Add package
        </button>
        <SaveStatus status={packageStatus} />
      </section>
    </div>
  )
}
