'use client'

import { useEffect, useState, type DragEvent, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { STORE_TEMPLATES, type StoreTemplateKey } from '@/lib/store-templates'
import { isSafeHttpsUrl } from '@/lib/url-safety'
import { PackageForm } from './store-package-form'
import { formatPrice, percentOff, type EditorCategory, type EditorPackage, type PackageValues } from './store-types'

export type { EditorCategory, EditorPackage } from './store-types'

interface Props {
  websiteId: string
  subdomain: string
  payoutsReady: boolean
  hasStripeAccount: boolean
  published: boolean
  hasServerToken: boolean
  template: StoreTemplateKey
  categories: EditorCategory[]
  packages: EditorPackage[]
}

const bySort = <T extends { sortOrder: number }>(a: T, b: T) => a.sortOrder - b.sortOrder

// The shop editor. Everything here saves straight away; the preview on the right updates after each change.
export function StoreEditor({ websiteId, subdomain, payoutsReady, hasStripeAccount, published, hasServerToken, template, categories, packages }: Props) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ categoryId: string | null; parentId: string | null } | null>(null)
  const [newToken, setNewToken] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropKey, setDropKey] = useState<string | null>(null)
  const [previewKey, setPreviewKey] = useState(0)
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'phone'>('desktop')

  const base = `/api/websites/${websiteId}`

  // Every change reloads the preview so it matches what is saved.
  useEffect(() => {
    setPreviewKey((k) => k + 1)
  }, [packages, categories, template])

  async function call(path: string, init: RequestInit, failMessage: string): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`${base}${path}`, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? failMessage)
        return false
      }
      router.refresh()
      return true
    } catch {
      setError(failMessage)
      return false
    } finally {
      setBusy(false)
    }
  }

  // ---- Derived data -------------------------------------------------------

  const catIds = new Set(categories.map((c) => c.id))
  const effectiveCategory = (p: EditorPackage) => (p.categoryId && catIds.has(p.categoryId) ? p.categoryId : null)
  const mains = packages.filter((p) => !p.parentId)
  const groupMains = (categoryId: string | null) =>
    mains.filter((p) => effectiveCategory(p) === categoryId).sort(bySort)
  const optionsOf = (id: string) => packages.filter((p) => p.parentId === id).sort(bySort)
  const listFor = (p: EditorPackage) => (p.parentId ? optionsOf(p.parentId) : groupMains(effectiveCategory(p)))
  const matches = (p: EditorPackage) => !query.trim() || p.name.toLowerCase().includes(query.trim().toLowerCase())
  const hiddenCount = packages.filter((p) => !p.visible).length

  const steps = [
    { done: payoutsReady, label: 'Connect payouts with Stripe', anchor: 'payouts' },
    { done: categories.length > 0, label: 'Create a category', anchor: 'shop' },
    { done: mains.length > 0, label: 'Add your first package', anchor: 'shop' },
    { done: published, label: 'Publish your site so buyers can see the shop', anchor: null },
    { done: hasServerToken, label: 'Install the server plugin to deliver purchases automatically (optional)', anchor: 'plugin' },
  ]

  // ---- Categories ---------------------------------------------------------

  async function addCategory(e: FormEvent) {
    e.preventDefault()
    const name = newCategory.trim()
    if (!name) return
    if (await call('/store-categories', { method: 'POST', body: JSON.stringify({ name }) }, 'Could not add the category')) {
      setNewCategory('')
    }
  }

  async function renameCategory(id: string, name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    await call(`/store-categories/${id}`, { method: 'PATCH', body: JSON.stringify({ name: trimmed }) }, 'Could not rename the category')
  }

  async function setCategoryVisible(cat: EditorCategory) {
    await call(`/store-categories/${cat.id}`, { method: 'PATCH', body: JSON.stringify({ visible: !cat.visible }) }, 'Could not change the category')
  }

  async function moveCategory(index: number, direction: -1 | 1) {
    const a = categories[index]
    const b = categories[index + direction]
    if (!a || !b) return
    await call(`/store-categories/${a.id}`, { method: 'PATCH', body: JSON.stringify({ sortOrder: b.sortOrder }) }, 'Could not reorder')
    await call(`/store-categories/${b.id}`, { method: 'PATCH', body: JSON.stringify({ sortOrder: a.sortOrder }) }, 'Could not reorder')
  }

  async function deleteCategory(id: string) {
    if (!window.confirm('Delete this category? Its packages move to "More" and stay in the shop.')) return
    await call(`/store-categories/${id}`, { method: 'DELETE' }, 'Could not delete the category')
  }

  // ---- Packages -----------------------------------------------------------

  async function savePackage(values: PackageValues, editing: EditorPackage | null) {
    if (editing) {
      const ok = await call(`/store-packages/${editing.id}`, { method: 'PATCH', body: JSON.stringify(values) }, 'Could not save the package')
      if (ok) setEditingId(null)
      return ok
    }
    if (!adding) return false
    const ok = await call(
      '/store-packages',
      {
        method: 'POST',
        body: JSON.stringify({ ...values, parentId: adding.parentId, categoryId: adding.parentId ? undefined : adding.categoryId }),
      },
      'Could not add the package',
    )
    if (ok) setAdding(null)
    return ok
  }

  async function setVisible(p: EditorPackage) {
    await call(`/store-packages/${p.id}`, { method: 'PATCH', body: JSON.stringify({ visible: !p.visible }) }, 'Could not change the package')
  }

  async function duplicate(p: EditorPackage) {
    await call(`/store-packages/${p.id}/duplicate`, { method: 'POST' }, 'Could not duplicate the package')
  }

  async function deletePackage(p: EditorPackage) {
    const what = p.parentId ? 'this option' : 'this package and its options'
    if (!window.confirm(`Delete ${what}? Past purchases are kept.`)) return
    await call(`/store-packages/${p.id}`, { method: 'DELETE' }, 'Could not delete the package')
  }

  async function saveOrder(items: Array<{ id: string; sortOrder: number; categoryId?: string | null }>) {
    await call('/store-order', { method: 'PATCH', body: JSON.stringify({ items }) }, 'Could not save the new order')
  }

  async function moveBy(p: EditorPackage, direction: -1 | 1) {
    const list = listFor(p)
    const i = list.findIndex((x) => x.id === p.id)
    const j = i + direction
    if (i < 0 || j < 0 || j >= list.length) return
    const next = [...list]
    ;[next[i], next[j]] = [next[j], next[i]]
    await saveOrder(next.map((x, k) => ({ id: x.id, sortOrder: k })))
  }

  // ---- Drag and drop ------------------------------------------------------

  const draggedPackage = () => packages.find((p) => p.id === dragId) ?? null

  function startDrag(e: DragEvent, p: EditorPackage) {
    setDragId(p.id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', p.id)
  }

  function endDrag() {
    setDragId(null)
    setDropKey(null)
  }

  // Over another package in the same list: reorder there.
  function overRow(e: DragEvent, target: EditorPackage) {
    const dragged = draggedPackage()
    if (!dragged || dragged.id === target.id) return
    const sameList = dragged.parentId ? dragged.parentId === target.parentId : !target.parentId && effectiveCategory(dragged) === effectiveCategory(target)
    if (!sameList) return
    e.preventDefault()
    setDropKey(target.id)
  }

  async function dropOnRow(e: DragEvent, target: EditorPackage) {
    e.preventDefault()
    const dragged = draggedPackage()
    endDrag()
    if (!dragged || dragged.id === target.id) return
    const sameList = dragged.parentId ? dragged.parentId === target.parentId : !target.parentId && effectiveCategory(dragged) === effectiveCategory(target)
    if (!sameList) return
    const list = listFor(target)
    const from = list.findIndex((p) => p.id === dragged.id)
    const to = list.findIndex((p) => p.id === target.id)
    if (from < 0 || to < 0) return
    const next = [...list]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    await saveOrder(next.map((p, k) => ({ id: p.id, sortOrder: k })))
  }

  // Over a category header: a main package can move into that category.
  function overCategory(e: DragEvent, categoryId: string | null) {
    const dragged = draggedPackage()
    if (!dragged || dragged.parentId || effectiveCategory(dragged) === categoryId) return
    e.preventDefault()
    setDropKey(`cat:${categoryId ?? 'none'}`)
  }

  async function dropOnCategory(e: DragEvent, categoryId: string | null) {
    e.preventDefault()
    const dragged = draggedPackage()
    endDrag()
    if (!dragged || dragged.parentId || effectiveCategory(dragged) === categoryId) return
    const from = listFor(dragged).filter((p) => p.id !== dragged.id)
    const to = groupMains(categoryId).filter((p) => p.id !== dragged.id)
    const items: Array<{ id: string; sortOrder: number; categoryId?: string | null }> = [
      ...from.map((p, k) => ({ id: p.id, sortOrder: k })),
      ...to.map((p, k) => ({ id: p.id, sortOrder: k })),
      { id: dragged.id, sortOrder: to.length, categoryId },
    ]
    await saveOrder(items)
  }

  // ---- Rendering ----------------------------------------------------------

  function renderRow(p: EditorPackage, isOption: boolean) {
    if (!matches(p) && !optionsOf(p.id).some(matches)) return null
    const list = listFor(p)
    const index = list.findIndex((x) => x.id === p.id)
    const soldOut = p.globalLimit !== null && p.soldCount >= p.globalLimit
    const left = p.globalLimit === null ? null : Math.max(0, p.globalLimit - p.soldCount)
    const was = p.compareAtCents && p.compareAtCents > p.priceCents ? p.compareAtCents : null
    const commandCount = p.deliveryCommands.length
    const options = isOption ? [] : optionsOf(p.id)
    const classes = [
      'store-row',
      isOption ? 'store-row-option' : '',
      p.visible ? '' : 'store-row-hidden',
      dropKey === p.id ? 'store-row-drop' : '',
      dragId === p.id ? 'store-row-dragging' : '',
    ]
      .filter(Boolean)
      .join(' ')

    return (
      <div key={p.id} className="store-item">
        {editingId === p.id ? (
          <PackageForm
            mode="edit"
            isOption={isOption}
            initial={{ ...p, categoryId: effectiveCategory(p) }}
            categories={categories}
            busy={busy}
            onSave={(values) => savePackage(values, p)}
            onCancel={() => setEditingId(null)}
          />
        ) : (
          <div
            className={classes}
            draggable={!busy}
            onDragStart={(e) => startDrag(e, p)}
            onDragEnd={endDrag}
            onDragOver={(e) => overRow(e, p)}
            onDrop={(e) => dropOnRow(e, p)}
          >
            <span className="store-handle" title="Drag to reorder" aria-hidden>
              ⋮⋮
            </span>
            {isSafeHttpsUrl(p.imageUrl) ? (
              <img className="store-thumb" src={p.imageUrl} alt="" referrerPolicy="no-referrer" />
            ) : (
              <span className="store-thumb store-thumb-empty" aria-hidden>
                {p.name.charAt(0).toUpperCase() || '?'}
              </span>
            )}
            <div className="store-row-info">
              <div className="store-row-title">
                <strong>{p.name}</strong>
                {p.badge && <span className="store-pill store-pill-badge">{p.badge}</span>}
                {p.featured && !isOption && <span className="store-pill">Featured</span>}
                {!p.visible && <span className="store-pill store-pill-muted">Hidden</span>}
                {soldOut && <span className="store-pill store-pill-warn">Sold out</span>}
              </div>
              <small>{p.description || (isOption ? 'Option' : 'No description')}</small>
              <small className="store-row-stats">
                {p.soldCount} sold
                {left !== null && !soldOut ? ` · ${left} left of ${p.globalLimit}` : ''}
                {' · '}
                {commandCount > 0 ? `${commandCount} server command${commandCount === 1 ? '' : 's'}` : 'no server commands'}
              </small>
            </div>
            <div className="store-row-price">
              {was && <s>{formatPrice(was)}</s>}
              <strong>{formatPrice(p.priceCents)}</strong>
              {was && <small className="store-save">-{percentOff(p.priceCents, was)}%</small>}
            </div>
            <div className="store-row-actions">
              <button type="button" disabled={busy || index <= 0} onClick={() => moveBy(p, -1)} title="Move up" aria-label="Move up">
                ↑
              </button>
              <button type="button" disabled={busy || index >= list.length - 1} onClick={() => moveBy(p, 1)} title="Move down" aria-label="Move down">
                ↓
              </button>
              <button type="button" disabled={busy} onClick={() => setEditingId(p.id)}>
                Edit
              </button>
              <button type="button" disabled={busy} onClick={() => duplicate(p)} title="Make a hidden copy">
                Duplicate
              </button>
              <button type="button" disabled={busy} onClick={() => setVisible(p)}>
                {p.visible ? 'Hide' : 'Show'}
              </button>
              <button type="button" disabled={busy} onClick={() => deletePackage(p)}>
                Delete
              </button>
            </div>
          </div>
        )}

        {options.length > 0 && (
          <div className="store-options">
            <small className="store-options-label">Options (buyers pick one of these)</small>
            {options.map((opt) => renderRow(opt, true))}
          </div>
        )}

        {!isOption && editingId !== p.id && (
          adding?.parentId === p.id ? (
            <div className="store-option-add">
              <PackageForm
                mode="new"
                isOption
                parentName={p.name}
                categories={categories}
                busy={busy}
                onSave={(values) => savePackage(values, null)}
                onCancel={() => setAdding(null)}
              />
            </div>
          ) : (
            <button type="button" className="store-add-option" disabled={busy} onClick={() => setAdding({ categoryId: effectiveCategory(p), parentId: p.id })}>
              + Add option to {p.name}
            </button>
          )
        )}
      </div>
    )
  }

  function renderCategory(cat: EditorCategory | null, index: number) {
    const categoryId = cat?.id ?? null
    const key = categoryId ?? 'none'
    const items = groupMains(categoryId)
    const shown = items.filter((p) => matches(p) || optionsOf(p.id).some(matches))
    const hiddenHere = items.filter((p) => !p.visible).length
    const isDropTarget = dropKey === `cat:${key}`
    return (
      <section
        key={key}
        id={cat ? `cat-${cat.id}` : undefined}
        className={`store-cat${cat && !cat.visible ? ' store-cat-hidden' : ''}${isDropTarget ? ' store-cat-drop' : ''}`}
        onDragOver={(e) => overCategory(e, categoryId)}
        onDrop={(e) => dropOnCategory(e, categoryId)}
      >
        <header className="store-cat-head">
          {cat ? (
            <input
              key={`${cat.id}-${cat.name}`}
              className="store-cat-name"
              defaultValue={cat.name}
              maxLength={60}
              aria-label="Category name"
              onBlur={(e) => {
                if (e.target.value.trim() !== cat.name) renameCategory(cat.id, e.target.value)
              }}
            />
          ) : (
            <h3 className="store-cat-title">More</h3>
          )}
          <span className="store-pill">
            {items.length} package{items.length === 1 ? '' : 's'}
          </span>
          {hiddenHere > 0 && <span className="store-pill store-pill-muted">{hiddenHere} hidden</span>}
          {cat && (
            <div className="store-row-actions">
              <button type="button" disabled={busy} onClick={() => setCategoryVisible(cat)}>
                {cat.visible ? 'Shown in shop' : 'Hidden from shop'}
              </button>
              <button type="button" disabled={busy || index === 0} onClick={() => moveCategory(index, -1)} aria-label="Move category up">
                ↑
              </button>
              <button type="button" disabled={busy || index === categories.length - 1} onClick={() => moveCategory(index, 1)} aria-label="Move category down">
                ↓
              </button>
              <button type="button" disabled={busy} onClick={() => deleteCategory(cat.id)}>
                Delete
              </button>
            </div>
          )}
        </header>
        {cat && !cat.visible && <p className="store-hint">Hidden: buyers cannot see this category or the packages in it.</p>}
        {!cat && <p className="store-hint">Packages without a category. Drag one onto a category to move it there.</p>}

        <div className="store-list">
          {shown.length === 0 && <p className="store-empty">{query ? 'Nothing here matches your search.' : 'Nothing here yet. Add a package below, or drag one here.'}</p>}
          {shown.map((p) => renderRow(p, false))}
        </div>

        {adding?.parentId === null && adding.categoryId === categoryId ? (
          <PackageForm
            mode="new"
            isOption={false}
            defaultCategoryId={categoryId}
            categories={categories}
            busy={busy}
            onSave={(values) => savePackage(values, null)}
            onCancel={() => setAdding(null)}
          />
        ) : (
          <button type="button" className="store-add-btn" disabled={busy} onClick={() => setAdding({ categoryId, parentId: null })}>
            + Add package to {cat ? cat.name : 'More'}
          </button>
        )}
      </section>
    )
  }

  // "More" holds packages without a category. It is always shown when there are no categories yet,
  // so a package can still be added straight away.
  const showMore =
    categories.length === 0 || mains.some((p) => effectiveCategory(p) === null) || (adding?.parentId === null && adding.categoryId === null)

  return (
    <div className="store-shell">
      <div className="store-main">
        {error && (
          <p className="store-editor-error" role="alert">
            {error}
          </p>
        )}

        <section className="settings-section">
          <h2>Setup steps</h2>
          <ol className="store-steps">
            {steps.map((step) => (
              <li key={step.label} className={step.done ? 'store-step-done' : ''}>
                <span className="store-step-mark" aria-hidden>
                  {step.done ? '✓' : '○'}
                </span>
                {step.anchor && !step.done ? <a href={`#${step.anchor}`}>{step.label}</a> : <span>{step.label}</span>}
              </li>
            ))}
          </ol>
        </section>

        <section className="settings-section" id="shop">
          <div className="store-shop-head">
            <div>
              <h2>Your packages</h2>
              <p className="settings-section-hint">
                {mains.length} package{mains.length === 1 ? '' : 's'} in {categories.length} categor{categories.length === 1 ? 'y' : 'ies'}
                {hiddenCount > 0 ? ` · ${hiddenCount} hidden` : ''}. Drag rows to reorder or move them between categories.
              </p>
            </div>
            <input className="store-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search packages" aria-label="Search packages" />
          </div>

          <form className="store-editor-inline" onSubmit={addCategory}>
            <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="New category, for example Ranks" maxLength={60} aria-label="New category name" />
            <button type="submit" disabled={busy || !newCategory.trim()}>
              Add category
            </button>
          </form>

          {categories.length === 0 && mains.length === 0 && (
            <p className="store-empty">Start by adding a category such as Ranks or Keys. Packages go inside categories.</p>
          )}

          <div className="store-cats">
            {categories.map((cat, index) => renderCategory(cat, index))}
            {showMore && renderCategory(null, categories.length)}
          </div>
        </section>

        <section className="settings-section" id="payouts">
          <h2>Get paid</h2>
          {payoutsReady ? (
            <p className="settings-section-hint">Payouts are connected. Buy buttons show on your shop.</p>
          ) : (
            <>
              <p className="settings-section-hint">
                Connect payouts through Stripe to sell packages. Stripe handles your identity and bank details on its own secure page; LumenBuild never sees them.
              </p>
              <form method="POST" action={`/api/websites/${websiteId}/store-payouts`}>
                <button type="submit" className="store-editor-connect">
                  {hasStripeAccount ? 'Finish payout setup' : 'Connect payouts with Stripe'}
                </button>
              </form>
            </>
          )}
        </section>

        <section className="settings-section">
          <h2>Template</h2>
          <p className="settings-section-hint">Pick how your shop is laid out.</p>
          <div className="store-editor-templates">
            {STORE_TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`store-editor-template${template === t.key ? ' store-editor-template-active' : ''}`}
                disabled={busy}
                onClick={() => call('/store-template', { method: 'PATCH', body: JSON.stringify({ template: t.key }) }, 'Could not change the template')}
              >
                <strong>{t.name}</strong>
                <span>{t.description}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="settings-section" id="plugin">
          <h2>Server plugin</h2>
          <p className="settings-section-hint">
            Install the LumenBuild plugin on your Minecraft server and paste this token into its config. After each payment, the commands you set on the package run on your server.
            {hasServerToken ? ' A token exists. Creating a new one replaces it, and the old one stops working.' : ''}
          </p>
          {newToken && (
            <div className="store-editor-form">
              <p className="settings-section-hint">Copy this token now. It will not be shown again.</p>
              <input readOnly value={newToken} onFocus={(e) => e.currentTarget.select()} />
            </div>
          )}
          <div className="store-editor-actions">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!window.confirm(hasServerToken ? 'Create a new token? The current one stops working.' : 'Create a server token?')) return
                setBusy(true)
                setError(null)
                const res = await fetch(`${base}/server-token`, { method: 'POST' })
                const data = await res.json().catch(() => ({}))
                setBusy(false)
                if (!res.ok) return setError(data.error ?? 'Could not create a token')
                setNewToken(data.token)
                router.refresh()
              }}
            >
              {hasServerToken ? 'Create a new token' : 'Create server token'}
            </button>
          </div>
        </section>
      </div>

      <aside className="store-preview-pane" aria-label="Live preview">
        <div className="store-preview-head">
          <strong>Live preview</strong>
          <div className="store-seg">
            <button type="button" className={previewWidth === 'desktop' ? 'on' : ''} onClick={() => setPreviewWidth('desktop')}>
              Desktop
            </button>
            <button type="button" className={previewWidth === 'phone' ? 'on' : ''} onClick={() => setPreviewWidth('phone')}>
              Phone
            </button>
          </div>
          <button type="button" onClick={() => setPreviewKey((k) => k + 1)}>
            Refresh
          </button>
        </div>
        <div className="store-preview-frame" style={{ maxWidth: previewWidth === 'phone' ? 390 : '100%' }}>
          <iframe key={previewKey} title="Shop preview" src={`${base}/store-preview`} />
        </div>
        <p className="store-hint">Buy buttons here do not start checkout. Checkout works on your live site.</p>
        {published ? (
          <a href={`/sites/${subdomain}`} target="_blank" rel="noopener">
            Open live shop
          </a>
        ) : (
          <p className="store-hint">Your site is not published yet, so buyers cannot see the shop.</p>
        )}
      </aside>
    </div>
  )
}
