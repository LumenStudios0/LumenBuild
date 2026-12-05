'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { STORE_TEMPLATES, type StoreTemplateKey } from '@/lib/store-templates'

function parseLimit(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  return Number.isInteger(n) && n > 0 ? n : null
}

export interface EditorCategory {
  id: string
  name: string
  sortOrder: number
}

export interface EditorPackage {
  id: string
  name: string
  description: string
  priceCents: number
  featured: boolean
  visible: boolean
  categoryId: string | null
  parentId: string | null
  sortOrder: number
  globalLimit: number | null
}

interface Props {
  websiteId: string
  subdomain: string
  payoutsReady: boolean
  hasStripeAccount: boolean
  template: StoreTemplateKey
  categories: EditorCategory[]
  packages: EditorPackage[]
}

function dollarsToCents(value: string): number | null {
  const n = Number.parseFloat(value)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n * 100)
}

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`
}

export function StoreEditor({ websiteId, subdomain, payoutsReady, hasStripeAccount, template, categories, packages }: Props) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [newCategory, setNewCategory] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  const base = `/api/websites/${websiteId}`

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

  async function pickTemplate(key: StoreTemplateKey) {
    await call('/store-template', { method: 'PATCH', body: JSON.stringify({ template: key }) }, 'Could not change template')
  }

  async function addCategory(e: FormEvent) {
    e.preventDefault()
    const name = newCategory.trim()
    if (!name) return
    if (await call('/store-categories', { method: 'POST', body: JSON.stringify({ name }) }, 'Could not add category')) {
      setNewCategory('')
    }
  }

  async function renameCategory(id: string, name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    await call(`/store-categories/${id}`, { method: 'PATCH', body: JSON.stringify({ name: trimmed }) }, 'Could not rename category')
  }

  async function moveCategory(index: number, direction: -1 | 1) {
    const a = categories[index]
    const b = categories[index + direction]
    if (!a || !b) return
    await call(`/store-categories/${a.id}`, { method: 'PATCH', body: JSON.stringify({ sortOrder: b.sortOrder }) }, 'Could not reorder')
    await call(`/store-categories/${b.id}`, { method: 'PATCH', body: JSON.stringify({ sortOrder: a.sortOrder }) }, 'Could not reorder')
  }

  async function deleteCategory(id: string) {
    if (!window.confirm('Delete this category? Its packages stay in the shop under "More".')) return
    await call(`/store-categories/${id}`, { method: 'DELETE' }, 'Could not delete category')
  }

  async function addPackage(e: FormEvent<HTMLFormElement>, parentId: string | null, categoryId: string | null) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const name = String(data.get('name') ?? '').trim()
    const cents = dollarsToCents(String(data.get('price') ?? ''))
    if (!name) return setError('Give it a name')
    if (cents === null) return setError('Enter a valid price')
    const ok = await call(
      '/store-packages',
      {
        method: 'POST',
        body: JSON.stringify({
          name,
          priceCents: cents,
          description: String(data.get('description') ?? '').trim() || null,
          featured: data.get('featured') === 'on',
          parentId,
          categoryId: parentId ? null : categoryId,
        }),
      },
      'Could not add package',
    )
    if (ok) form.reset()
  }

  async function updatePackage(id: string, patch: Partial<EditorPackage>) {
    return call(`/store-packages/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }, 'Could not update package')
  }

  async function deletePackage(id: string) {
    if (!window.confirm('Delete this package and its options?')) return
    await call(`/store-packages/${id}`, { method: 'DELETE' }, 'Could not delete package')
  }

  async function movePackage(pkg: EditorPackage, siblings: EditorPackage[], direction: -1 | 1) {
    const list = [...siblings].sort((a, b) => a.sortOrder - b.sortOrder)
    const i = list.findIndex((p) => p.id === pkg.id)
    const j = i + direction
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    for (let k = 0; k < list.length; k++) {
      if (list[k].sortOrder !== k) await updatePackage(list[k].id, { sortOrder: k } as Partial<EditorPackage>)
    }
  }

  async function saveEdit(e: FormEvent<HTMLFormElement>, pkg: EditorPackage) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const name = String(data.get('name') ?? '').trim()
    const cents = dollarsToCents(String(data.get('price') ?? ''))
    if (!name || cents === null) return setError('Name and a valid price are required')
    const ok = await updatePackage(pkg.id, {
      name,
      priceCents: cents,
      description: String(data.get('description') ?? '').trim() || null,
      featured: data.get('featured') === 'on',
      globalLimit: parseLimit(String(data.get('globalLimit') ?? '')),
      ...(pkg.parentId === null && data.get('categoryId')
        ? { categoryId: String(data.get('categoryId')) }
        : {}),
    } as Partial<EditorPackage>)
    if (ok) setEditingId(null)
  }

  const mains = packages.filter((p) => !p.parentId)
  const optionsOf = (id: string) => packages.filter((p) => p.parentId === id)
  const uncategorized = mains.filter((p) => !p.categoryId || !categories.some((c) => c.id === p.categoryId))

  function siblingsOf(categoryId: string | null) {
    return mains.filter((p) => p.categoryId === categoryId).sort((a, b) => a.sortOrder - b.sortOrder)
  }

  function renderPackage(pkg: EditorPackage, categoryId: string | null) {
    const options = optionsOf(pkg.id)
    const isEditing = editingId === pkg.id
    return (
      <div key={pkg.id} className={`store-editor-pkg${pkg.visible ? '' : ' store-editor-pkg-hidden'}`}>
        {isEditing ? (
          <form className="store-editor-form" onSubmit={(e) => saveEdit(e, pkg)}>
            <input name="name" defaultValue={pkg.name} maxLength={60} required />
            <input name="price" defaultValue={(pkg.priceCents / 100).toFixed(2)} inputMode="decimal" required />
            <textarea name="description" defaultValue={pkg.description} maxLength={500} rows={2} placeholder="Description" />
            {pkg.parentId === null && (
              <select name="categoryId" defaultValue={categoryId ?? ''}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <label className="store-editor-check">
              <input type="checkbox" name="featured" defaultChecked={pkg.featured} /> Featured
            </label>
            <input name="globalLimit" defaultValue={pkg.globalLimit ?? ''} inputMode="numeric" placeholder="Total sales limit (blank = unlimited)" />
            <div className="store-editor-actions">
              <button type="submit" disabled={busy}>Save</button>
              <button type="button" onClick={() => setEditingId(null)}>Cancel</button>
            </div>
          </form>
        ) : (
          <div className="store-editor-row">
            <div className="store-editor-info">
              <strong>{pkg.name}</strong>
              {pkg.featured && <span className="store-editor-tag">Featured</span>}
              {pkg.globalLimit !== null && <span className="store-editor-tag">Limit {pkg.globalLimit}</span>}
              {!pkg.visible && <span className="store-editor-tag">Hidden</span>}
              {pkg.description && <small>{pkg.description}</small>}
            </div>
            <span className="store-editor-price">{formatPrice(pkg.priceCents)}</span>
            <div className="store-editor-actions">
              <button type="button" disabled={busy || siblingsOf(categoryId).findIndex((p) => p.id === pkg.id) === 0} onClick={() => movePackage(pkg, siblingsOf(categoryId), -1)}>↑</button>
              <button type="button" disabled={busy || siblingsOf(categoryId).findIndex((p) => p.id === pkg.id) === siblingsOf(categoryId).length - 1} onClick={() => movePackage(pkg, siblingsOf(categoryId), 1)}>↓</button>
              <button type="button" onClick={() => setEditingId(pkg.id)}>Edit</button>
              <button type="button" disabled={busy} onClick={() => updatePackage(pkg.id, { visible: !pkg.visible })}>
                {pkg.visible ? 'Hide' : 'Show'}
              </button>
              <button type="button" disabled={busy} onClick={() => deletePackage(pkg.id)}>Delete</button>
            </div>
          </div>
        )}

        {options.length > 0 && (
          <ul className="store-editor-options">
            {options.map((opt) => (
              <li key={opt.id} className="store-editor-row">
                <div className="store-editor-info">
                  <span>↳ {opt.name}</span>
                  {!opt.visible && <span className="store-editor-tag">Hidden</span>}
                </div>
                <span className="store-editor-price">{formatPrice(opt.priceCents)}</span>
                <div className="store-editor-actions">
                  <button type="button" disabled={busy} onClick={() => updatePackage(opt.id, { visible: !opt.visible })}>
                    {opt.visible ? 'Hide' : 'Show'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => deletePackage(opt.id)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {pkg.parentId === null && (
          <form
            className="store-editor-inline"
            onSubmit={(e) => addPackage(e, pkg.id, null)}
          >
            <input name="name" placeholder="Option name (e.g. 30 days)" maxLength={60} required />
            <input name="price" placeholder="Price" inputMode="decimal" required />
            <button type="submit" disabled={busy}>Add option</button>
          </form>
        )}
      </div>
    )
  }

  return (
    <div className="store-editor">
      {error && <p className="store-editor-error" role="alert">{error}</p>}

      <section className="settings-section">
        <h2>Template</h2>
        <p className="settings-section-hint">Pick how your shop looks on your site.</p>
        <div className="store-editor-templates">
          {STORE_TEMPLATES.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`store-editor-template${template === t.key ? ' store-editor-template-active' : ''}`}
              disabled={busy}
              onClick={() => pickTemplate(t.key)}
            >
              <strong>{t.name}</strong>
              <span>{t.description}</span>
            </button>
          ))}
        </div>
        <p className="settings-section-hint">
          <a href={`/sites/${subdomain}`} target="_blank" rel="noopener">Preview your site</a> (published sites only)
        </p>
      </section>

      <section className="settings-section">
        <h2>Get paid</h2>
        {payoutsReady ? (
          <p className="settings-section-hint">Payouts are connected. Buy buttons show on your store.</p>
        ) : (
          <>
            <p className="settings-section-hint">
              Connect payouts through Stripe to sell packages. Stripe handles your identity and bank details on its own secure
              page; LumenBuild never sees them. You can create a Stripe account there if you don&apos;t have one.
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
        <h2>Categories</h2>
        <form className="store-editor-inline" onSubmit={addCategory}>
          <input
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder="New category (e.g. Ranks)"
            maxLength={60}
          />
          <button type="submit" disabled={busy || !newCategory.trim()}>Add category</button>
        </form>
        {categories.length === 0 && <p className="settings-section-hint">No categories yet. Packages will go into a General category automatically.</p>}
      </section>

      {categories.map((cat, index) => {
        const items = mains.filter((p) => p.categoryId === cat.id)
        return (
          <section key={cat.id} className="settings-section store-editor-category">
            <div className="store-editor-cat-head">
              <input
                className="store-editor-cat-name"
                defaultValue={cat.name}
                maxLength={60}
                onBlur={(e) => {
                  if (e.target.value.trim() !== cat.name) renameCategory(cat.id, e.target.value)
                }}
              />
              <div className="store-editor-actions">
                <button type="button" disabled={busy || index === 0} onClick={() => moveCategory(index, -1)}>↑</button>
                <button type="button" disabled={busy || index === categories.length - 1} onClick={() => moveCategory(index, 1)}>↓</button>
                <button type="button" disabled={busy} onClick={() => deleteCategory(cat.id)}>Delete</button>
              </div>
            </div>
            {items.length === 0 && <p className="settings-section-hint">No packages in this category yet.</p>}
            {items.map((pkg) => renderPackage(pkg, cat.id))}
            <form className="store-editor-add" onSubmit={(e) => addPackage(e, null, cat.id)}>
              <h3>Add package to {cat.name}</h3>
              <div className="store-editor-form-grid">
                <input name="name" placeholder="Package name" maxLength={60} required />
                <input name="price" placeholder="Price (e.g. 9.99)" inputMode="decimal" required />
              </div>
              <textarea name="description" placeholder="Description (optional)" maxLength={500} rows={2} />
              <label className="store-editor-check">
                <input type="checkbox" name="featured" /> Featured
              </label>
              <button type="submit" disabled={busy}>Add package</button>
            </form>
          </section>
        )
      })}

      {uncategorized.length > 0 && (
        <section className="settings-section store-editor-category">
          <h2>More</h2>
          <p className="settings-section-hint">These packages are not in a category. Edit one and pick a category to move it.</p>
          {uncategorized.map((pkg) => renderPackage(pkg, null))}
        </section>
      )}
    </div>
  )
}
