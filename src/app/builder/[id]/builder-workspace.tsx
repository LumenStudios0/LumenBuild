'use client'

import { useState } from 'react'
import Link from 'next/link'
import { BrandLogo } from '@/components/brand-logo'
import { CanvasEditor } from './canvas-editor'
import {
  renderWebsiteHtml,
  type CanvasElement,
  type WebsiteDocument,
  type ServerInfoData,
  type StorePackageData,
} from '@/lib/site-renderer'

interface ChatMessage {
  role: 'user' | 'assistant' | 'error'
  content: string
}

type PreviewWidth = 'desktop' | 'tablet' | 'mobile'

// Turns the AI's stacked sections into free-form elements so they can be moved in the editor.
// Only the headline, body text and button of each section are carried over; lists such as the
// store, staff and FAQ items become their heading only for now.
function sectionsToElements(doc: WebsiteDocument | null): CanvasElement[] {
  if (doc?.elements?.length) return doc.elements
  const out: CanvasElement[] = []
  ;(doc?.sections ?? []).forEach((section, i) => {
    const props = section.props ?? {}
    const y = 40 + i * 180
    const heading = String(props.heading ?? props.title ?? props.serverName ?? section.type)
    out.push({ id: `s${i}-h`, kind: 'heading', x: 80, y, width: 1040, height: 60, text: heading })
    const body = props.subheading ?? props.description ?? props.text
    if (body) out.push({ id: `s${i}-t`, kind: 'text', x: 80, y: y + 64, width: 1040, height: 60, text: String(body) })
    const button = props.ctaText ?? props.buttonText
    if (button) out.push({ id: `s${i}-b`, kind: 'button', x: 80, y: y + 128, width: 220, height: 46, text: String(button), href: '#' })
  })
  return out
}

const NEW_ELEMENT_DEFAULTS: Record<'heading' | 'text' | 'button' | 'box', { text?: string; width: number; height: number }> = {
  heading: { text: 'New heading', width: 600, height: 70 },
  text: { text: 'Your text here', width: 500, height: 60 },
  button: { text: 'Button', width: 200, height: 50 },
  box: { width: 300, height: 150 },
}

const PREVIEW_WIDTHS: Record<PreviewWidth, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '390px',
}

const EXAMPLE_PROMPTS = [
  'Create a professional Minecraft survival server website with a dark theme, green accents, a large hero section, server status, staff team, voting links, and a store.',
  'Make a skyblock server site with a blue and white theme, a store, and a Discord section.',
  'Build a simple factions server website with a hero, server status, and voting links - no store yet.',
]

export function BuilderWorkspace({
  website,
  initialDocument,
  serverInfo,
  storePackages,
  tebexStoreUrl,
  creditSummary,
  allowedModels,
}: {
  website: { id: string; name: string; status: string; published: boolean; subdomain: string }
  initialDocument: WebsiteDocument | null
  serverInfo: ServerInfoData | null
  storePackages: StorePackageData[]
  tebexStoreUrl: string | null
  creditSummary: { creditsRemaining: number; monthlyAllowance: number } | null
  allowedModels: Array<{ key: string; label: string; disabled: boolean; comingSoon: boolean }>
}) {
  const [document, setDocument] = useState<WebsiteDocument | null>(initialDocument)
  const [messages, setMessages] = useState<ChatMessage[]>(
    initialDocument
      ? [{ role: 'assistant', content: 'This site is already generated. Describe a change and I’ll update it.' }]
      : [{ role: 'assistant', content: 'Describe your Minecraft server and I’ll build a site for it.' }],
  )
  const [prompt, setPrompt] = useState('')
  const [generating, setGenerating] = useState(false)
  const [creditsRemaining, setCreditsRemaining] = useState(creditSummary?.creditsRemaining ?? null)
  const [lastCallCredits, setLastCallCredits] = useState<number | null>(null)
  const [modelKey, setModelKey] = useState(allowedModels.find((m) => !m.disabled)?.key ?? 'gemini-hydrogen')
  const [previewWidth, setPreviewWidth] = useState<PreviewWidth>('desktop')
  const [published, setPublished] = useState(website.published)
  const [publishing, setPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  const [editing, setEditing] = useState(false)
  const [canvasElements, setCanvasElements] = useState<CanvasElement[]>([])
  const [canvasHeight, setCanvasHeight] = useState(800)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [layoutSaving, setLayoutSaving] = useState(false)
  const [layoutError, setLayoutError] = useState<string | null>(null)

  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [versions, setVersions] = useState<
    Array<{ id: string; label: string | null; prompt: string | null; createdBy: string | null; createdAt: string }>
  >([])
  const [currentVersionId, setCurrentVersionId] = useState<string | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)

  async function openHistory() {
    setHistoryOpen(true)
    setHistoryLoading(true)
    try {
      const response = await fetch(`/api/websites/${website.id}/versions`)
      const body = await response.json()
      if (response.ok) {
        setVersions(body.versions)
        setCurrentVersionId(body.currentVersionId)
      }
    } finally {
      setHistoryLoading(false)
    }
  }

  async function restoreVersion(versionId: string) {
    setRestoringId(versionId)
    try {
      const response = await fetch(`/api/websites/${website.id}/versions/${versionId}/restore`, { method: 'POST' })
      const body = await response.json()
      if (response.ok) {
        setDocument(body.document)
        setCurrentVersionId(versionId)
        setMessages((prev) => [...prev, { role: 'assistant', content: 'Restored an earlier version.' }])
        setHistoryOpen(false)
      }
    } finally {
      setRestoringId(null)
    }
  }

  async function handlePublishToggle() {
    setPublishing(true)
    setPublishError(null)
    try {
      const response = await fetch(`/api/websites/${website.id}/publish`, {
        method: published ? 'DELETE' : 'POST',
      })
      const body = await response.json()
      if (!response.ok) {
        setPublishError(body.error || 'Could not update publish status.')
        return
      }
      if (body.review === 'PENDING') {
        setPublished(false)
        setPublishError(
          `Submitted for review. You are position ${body.position ?? '—'} in the queue, about ${body.etaMinutes ?? '—'} minutes.`,
        )
        return
      }
      setPublished(Boolean(body.published))
    } catch {
      setPublishError('Network error - please try again.')
    } finally {
      setPublishing(false)
    }
  }

  async function handleSubmit() {
    const trimmed = prompt.trim()
    if (!trimmed || generating) return

    const mode = document ? 'edit' : 'generate'
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }])
    setPrompt('')
    setGenerating(true)

    try {
      const response = await fetch(`/api/websites/${website.id}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed, mode, modelKey }),
      })
      const body = await response.json()

      if (!response.ok) {
        const message =
          body.error === 'out_of_credits'
            ? `You're out of AI credits for this month (${body.remaining} left, ~${body.required} needed). Upgrade your plan for more.`
            : body.error === 'model_not_available'
              ? 'Your plan doesn’t include that AI model.'
              : body.error || 'Something went wrong generating your site. Please try again.'
        setMessages((prev) => [...prev, { role: 'error', content: message }])
        return
      }

      setDocument(body.document)
      setCreditsRemaining(body.creditsRemaining ?? creditsRemaining)
      setLastCallCredits(body.creditsUsedThisCall ?? null)
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: body.document?.changeSummary || (mode === 'generate' ? 'Generated your site.' : 'Updated your site.'),
        },
      ])
    } catch {
      setMessages((prev) => [...prev, { role: 'error', content: 'Network error - please try again.' }])
    } finally {
      setGenerating(false)
    }
  }

  function startEditing() {
    const elements = sectionsToElements(document)
    const lowest = elements.reduce((max, el) => Math.max(max, el.y + el.height), 0)
    setCanvasElements(elements)
    setCanvasHeight(Math.max(800, document?.canvasHeight ?? 0, lowest + 160))
    setSelectedId(null)
    setLayoutError(null)
    setEditing(true)
  }

  function cancelEditing() {
    setEditing(false)
    setSelectedId(null)
    setLayoutError(null)
  }

  function addElement(kind: 'heading' | 'text' | 'button' | 'box') {
    const id = `e${Date.now()}`
    const defaults = NEW_ELEMENT_DEFAULTS[kind]
    setCanvasElements((prev) => [
      ...prev,
      { id, kind, x: 100, y: 40, width: defaults.width, height: defaults.height, text: defaults.text, href: kind === 'button' ? '#' : undefined },
    ])
    setSelectedId(id)
  }

  function deleteSelected() {
    if (!selectedId) return
    setCanvasElements((prev) => prev.filter((el) => el.id !== selectedId))
    setSelectedId(null)
  }

  async function saveLayout() {
    setLayoutSaving(true)
    setLayoutError(null)
    const nextDocument: WebsiteDocument = { theme: document?.theme, sections: [], elements: canvasElements, canvasHeight }
    try {
      const response = await fetch(`/api/websites/${website.id}/document`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document: nextDocument, label: 'Layout edit' }),
      })
      const body = await response.json()
      if (!response.ok) {
        setLayoutError(body.error || 'Could not save the layout.')
        return
      }
      setDocument(nextDocument)
      setCurrentVersionId(body.versionId)
      setEditing(false)
      setSelectedId(null)
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Saved your layout.' }])
    } catch {
      setLayoutError('Network error - please try again.')
    } finally {
      setLayoutSaving(false)
    }
  }

  const previewSrcDoc = renderWebsiteHtml(document, {
    storePackages,
    tebexStoreUrl,
    serverInfo,
  })

  return (
    <div className="builder">
      <header className="builder-topbar">
        <div className="builder-topbar-left">
          <Link href="/dashboard" className="builder-brand-link" aria-label="Lumen Build home">
            <BrandLogo size={26} />
          </Link>
          <Link href="/dashboard" className="builder-back">
            ← Dashboard
          </Link>
          <span className="builder-site-name">{website.name}</span>
          <span className="builder-save-status">
            {generating ? 'Generating…' : document ? 'All changes saved' : 'Not generated yet'}
          </span>
        </div>
        <div className="builder-topbar-right">
          {published && (
            <a href={`/sites/${website.subdomain}`} target="_blank" rel="noopener" className="builder-live-link">
              /sites/{website.subdomain} ↗
            </a>
          )}
          <button type="button" className="builder-topbar-btn" onClick={openHistory}>
            History
          </button>
          <button
            type="button"
            className="builder-topbar-btn builder-publish-btn"
            disabled={publishing || !document}
            title={!document ? 'Generate the site before publishing it' : undefined}
            onClick={handlePublishToggle}
          >
            {publishing ? (published ? 'Unpublishing…' : 'Publishing…') : published ? 'Unpublish' : 'Publish'}
          </button>
        </div>
      </header>

      {publishError && <div className="builder-publish-error">{publishError}</div>}

      {historyOpen && (
        <div className="history-panel-backdrop" onClick={() => setHistoryOpen(false)}>
          <div className="history-panel" onClick={(e) => e.stopPropagation()}>
            <div className="history-panel-header">
              <h2>Version History</h2>
              <button type="button" onClick={() => setHistoryOpen(false)}>
                ✕
              </button>
            </div>
            {historyLoading ? (
              <p className="settings-section-hint">Loading…</p>
            ) : versions.length === 0 ? (
              <p className="settings-section-hint">No versions yet.</p>
            ) : (
              <ul className="history-list">
                {versions.map((version) => (
                  <li key={version.id} className={version.id === currentVersionId ? 'history-item-current' : ''}>
                    <div>
                      <strong>{version.label || version.createdBy || 'Version'}</strong>
                      <span className="history-item-date">{new Date(version.createdAt).toLocaleString()}</span>
                      {version.prompt && <p className="history-item-prompt">&ldquo;{version.prompt}&rdquo;</p>}
                    </div>
                    {version.id === currentVersionId ? (
                      <span className="history-current-badge">Current</span>
                    ) : (
                      <button
                        type="button"
                        className="settings-save-btn"
                        disabled={restoringId === version.id}
                        onClick={() => restoreVersion(version.id)}
                      >
                        {restoringId === version.id ? 'Restoring…' : 'Restore'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div className="builder-body">
        <aside className="builder-chat">
          <div className="builder-chat-messages">
            {messages.map((message, index) => (
              <div key={index} className={`builder-chat-msg builder-chat-${message.role}`}>
                {message.content}
              </div>
            ))}
            {generating && <div className="builder-chat-msg builder-chat-assistant builder-chat-pending">Working on it…</div>}
          </div>

          {!document && (
            <div className="builder-examples">
              <p>Try:</p>
              {EXAMPLE_PROMPTS.map((example) => (
                <button key={example} type="button" onClick={() => setPrompt(example)} className="builder-example-btn">
                  {example}
                </button>
              ))}
            </div>
          )}

          {allowedModels.length > 0 && (
            <div className="builder-model-picker">
              <label htmlFor="builder-model-select">AI model</label>
              <select id="builder-model-select" value={modelKey} onChange={(e) => setModelKey(e.target.value)} disabled={generating}>
                {allowedModels.map((model) => (
                  <option key={model.key} value={model.key} disabled={model.disabled} style={model.disabled ? { color: '#6b6780' } : undefined}>
                    {model.comingSoon ? `${model.label} (under development)` : model.disabled ? `${model.label} (not on your plan)` : model.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="builder-chat-input">
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  handleSubmit()
                }
              }}
              placeholder={document ? 'Describe a change…' : 'Describe your Minecraft server website…'}
              disabled={generating}
              rows={3}
            />
            <button type="button" onClick={handleSubmit} disabled={generating || !prompt.trim()}>
              {generating ? 'Generating…' : document ? 'Update' : 'Generate'}
            </button>
          </div>

          <div className="builder-token-usage">
            {creditsRemaining !== null && <span>{creditsRemaining.toLocaleString()} AI credits left this period</span>}
            {lastCallCredits !== null && (
              <span className="builder-token-last">
                Last request used {lastCallCredits.toLocaleString()} credit{lastCallCredits === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </aside>

        <main className="builder-preview-pane">
          <div className="builder-preview-controls">
            {!editing &&
              (['desktop', 'tablet', 'mobile'] as PreviewWidth[]).map((width) => (
                <button
                  key={width}
                  type="button"
                  className={`builder-preview-toggle${previewWidth === width ? ' builder-preview-toggle-active' : ''}`}
                  onClick={() => setPreviewWidth(width)}
                >
                  {width[0].toUpperCase() + width.slice(1)}
                </button>
              ))}
            {editing ? (
              <>
                <button type="button" className="builder-preview-toggle" onClick={() => addElement('heading')}>+ Heading</button>
                <button type="button" className="builder-preview-toggle" onClick={() => addElement('text')}>+ Text</button>
                <button type="button" className="builder-preview-toggle" onClick={() => addElement('button')}>+ Button</button>
                <button type="button" className="builder-preview-toggle" onClick={() => addElement('box')}>+ Box</button>
                <button type="button" className="builder-preview-toggle" disabled={!selectedId} onClick={deleteSelected}>Delete</button>
                <button type="button" className="builder-preview-toggle" onClick={cancelEditing}>Cancel</button>
                <button type="button" className="builder-topbar-btn builder-publish-btn" disabled={layoutSaving} onClick={saveLayout}>
                  {layoutSaving ? 'Saving…' : 'Save layout'}
                </button>
                {layoutError && <span className="builder-publish-error">{layoutError}</span>}
              </>
            ) : (
              <button type="button" className="builder-topbar-btn" disabled={!document} onClick={startEditing}>
                Edit layout
              </button>
            )}
          </div>
          <div className="builder-preview-frame-wrap">
            {editing ? (
              <CanvasEditor
                elements={canvasElements}
                canvasHeight={canvasHeight}
                background={document?.theme?.backgroundColor || '#07060b'}
                primary={document?.theme?.primaryColor || '#7b3ff2'}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onChange={setCanvasElements}
              />
            ) : (
              <iframe
                key={JSON.stringify(document)}
                title="Website preview"
                srcDoc={previewSrcDoc}
                style={{ width: PREVIEW_WIDTHS[previewWidth] }}
                className="builder-preview-frame"
                sandbox="allow-same-origin"
              />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
