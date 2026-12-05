'use client'

import { useState, type FormEvent } from 'react'
import { isSafeHttpsUrl } from '@/lib/url-safety'
import {
  BADGE_IDEAS,
  centsToInput,
  dollarsToCents,
  formatPrice,
  percentOff,
  type EditorCategory,
  type EditorPackage,
  type PackageValues,
} from './store-types'

interface Props {
  mode: 'new' | 'edit'
  /** Options (subpackages) have no category or featured flag of their own. */
  isOption: boolean
  initial?: EditorPackage
  categories: EditorCategory[]
  defaultCategoryId?: string | null
  parentName?: string
  busy: boolean
  onSave: (values: PackageValues) => Promise<boolean>
  onCancel: () => void
}

// One form for every package and option. Each field has a label and a short line saying what it does.
export function PackageForm({ mode, isOption, initial, categories, defaultCategoryId = null, parentName, busy, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [price, setPrice] = useState(initial ? centsToInput(initial.priceCents) : '')
  const [was, setWas] = useState(centsToInput(initial?.compareAtCents))
  const [badge, setBadge] = useState(initial?.badge ?? '')
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [featured, setFeatured] = useState(initial?.featured ?? false)
  const [visible, setVisible] = useState(initial?.visible ?? true)
  const [limit, setLimit] = useState(initial?.globalLimit ? String(initial.globalLimit) : '')
  const [commands, setCommands] = useState((initial?.deliveryCommands ?? []).join('\n'))
  const [categoryId, setCategoryId] = useState(initial ? (initial.categoryId ?? '') : (defaultCategoryId ?? ''))
  const [formError, setFormError] = useState<string | null>(null)

  const priceCents = dollarsToCents(price)
  const wasCents = was.trim() ? dollarsToCents(was) : null
  const trimmedUrl = imageUrl.trim()
  const commandLines = commands.split('\n').map((line) => line.trim()).filter(Boolean)

  const summary =
    priceCents === null
      ? 'Enter a price to see how it looks'
      : wasCents !== null && wasCents > priceCents
        ? `${formatPrice(priceCents)} (was ${formatPrice(wasCents)}, save ${percentOff(priceCents, wasCents)}%)`
        : formatPrice(priceCents)

  function validate(): string | null {
    if (!name.trim()) return 'Give it a name buyers will recognise'
    if (priceCents === null) return 'Enter a price such as 9.99'
    if (was.trim() && wasCents === null) return 'Enter the "was" price such as 14.99, or leave it empty'
    if (wasCents !== null && wasCents <= priceCents) return 'The "was" price must be higher than the price, or leave it empty'
    if (trimmedUrl && !isSafeHttpsUrl(trimmedUrl)) return 'The image link must start with https://'
    if (limit.trim() && !/^[1-9]\d{0,6}$/.test(limit.trim())) return 'The sales limit must be a whole number, 1 or more'
    if (commandLines.some((line) => line.length > 300)) return 'Each server command must be 300 characters or fewer'
    return null
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const problem = validate()
    if (problem) return setFormError(problem)
    setFormError(null)
    const values: PackageValues = {
      name: name.trim(),
      description: description.trim() || null,
      priceCents: priceCents ?? 0,
      compareAtCents: wasCents,
      badge: badge.trim() || null,
      imageUrl: trimmedUrl || null,
      featured: isOption ? false : featured,
      visible,
      globalLimit: limit.trim() ? Number(limit.trim()) : null,
      deliveryCommands: commandLines,
    }
    if (!isOption) values.categoryId = categoryId || null
    await onSave(values)
  }

  function insertPlayerTag() {
    setCommands((current) => (current && !current.endsWith('\n') ? `${current} {player}` : `${current}{player}`))
  }

  const heading =
    mode === 'new'
      ? isOption
        ? `New option for ${parentName ?? 'this package'}`
        : 'New package'
      : `Edit ${initial?.name ?? 'package'}`

  return (
    <form className="store-form" onSubmit={submit} noValidate>
      <div className="store-form-head">
        <strong>{heading}</strong>
        <span className="store-hint">Fields marked * are required. Changes show up in the preview on the right.</span>
      </div>

      <div className="store-form-grid">
        <label className="store-field">
          <span>Name *</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="VIP rank" autoFocus />
          <small>The title buyers see.</small>
        </label>

        <label className="store-field">
          <span>Price (USD) *</span>
          <span className="store-money">
            <b>$</b>
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="9.99" />
          </span>
          <small>What buyers pay. Stripe needs at least $0.50 to sell.</small>
        </label>

        <label className="store-field">
          <span>&quot;Was&quot; price (optional)</span>
          <span className="store-money">
            <b>$</b>
            <input value={was} onChange={(e) => setWas(e.target.value)} inputMode="decimal" placeholder="14.99" />
          </span>
          <small>Shown crossed out next to the price to show a discount.</small>
        </label>

        <div className="store-field">
          <span>Badge (optional)</span>
          <input value={badge} onChange={(e) => setBadge(e.target.value)} maxLength={24} placeholder="Best value" />
          <span className="store-chips">
            {BADGE_IDEAS.map((idea) => (
              <button key={idea} type="button" className="store-chip" onClick={() => setBadge(idea)}>
                {idea}
              </button>
            ))}
            {badge && (
              <button type="button" className="store-chip" onClick={() => setBadge('')}>
                Remove
              </button>
            )}
          </span>
          <small>A short label on the card.</small>
        </div>

        <label className="store-field store-field-wide">
          <span>Image link (optional)</span>
          <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://example.com/vip.png" />
          <small>A direct https:// link to an image. Leave it empty to show no image.</small>
          {isSafeHttpsUrl(trimmedUrl) && <img className="store-form-thumb" src={trimmedUrl} alt="" referrerPolicy="no-referrer" />}
        </label>

        <label className="store-field store-field-wide">
          <span>Description (optional)</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="What does this get the buyer?" />
          <small>{description.length}/500</small>
        </label>

        <label className="store-field">
          <span>Sales limit (optional)</span>
          <input value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="numeric" placeholder="Unlimited" />
          <small>
            {initial ? `${initial.soldCount} sold so far. ` : ''}Once this many have sold, the package shows as sold out.
          </small>
        </label>

        {!isOption && (
          <label className="store-field">
            <span>Category</span>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">More (no category)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <small>Where the package appears in the shop.</small>
          </label>
        )}

        <div className="store-field store-field-wide store-toggles">
          <label className="store-check">
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            Shown in the shop
          </label>
          {!isOption && (
            <label className="store-check">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
              Featured (highlighted on the shop)
            </label>
          )}
        </div>

        <div className="store-field store-field-wide">
          <span>When someone buys (server commands)</span>
          <textarea
            value={commands}
            onChange={(e) => setCommands(e.target.value)}
            rows={3}
            placeholder={'lp user {player} parent set vip\nmsg {player} Thanks for supporting us!'}
          />
          <div className="store-inline-actions">
            <button type="button" className="store-chip" onClick={insertPlayerTag}>
              Insert {'{player}'}
            </button>
            <small>
              One command per line, run on your server after payment. {'{player}'} becomes the buyer&apos;s Minecraft name.
              Needs the LumenBuild plugin installed on your server.
            </small>
          </div>
        </div>
      </div>

      <div className="store-summary">
        Buyers see: <strong>{summary}</strong>
      </div>
      {formError && (
        <p className="store-form-error" role="alert">
          {formError}
        </p>
      )}
      <div className="store-form-actions">
        <button type="submit" className="store-btn-primary" disabled={busy}>
          {mode === 'new' ? (isOption ? 'Add option' : 'Add package') : 'Save changes'}
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  )
}
