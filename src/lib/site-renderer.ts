import { sanitizeSiteHtml } from '@/lib/html-sanitize'
import { normalizeStoreTemplate } from '@/lib/store-templates'
import { isSafeHttpsUrl } from '@/lib/url-safety'
// Turns the AI's structured JSON website document into a real, standalone HTML page - not a
// screenshot. Used both for the live editor preview (spec Step 8: "do not use a static screenshot
// as the website preview") and, later, for whatever actually gets published.
//
// Deliberately dependency-free (no React) so this same function can one day run at publish time
// without dragging the whole app runtime along for the ride.

export interface WebsiteTheme {
  primaryColor?: string
  backgroundColor?: string
  font?: string
}

export interface WebsiteSection {
  type: string
  props?: Record<string, unknown>
}

/** A free-positioned element on the editor canvas. Positions are in px on a 1200px-wide canvas. */
export interface CanvasElement {
  id: string
  kind: 'heading' | 'text' | 'button' | 'image' | 'box'
  x: number
  y: number
  width: number
  height: number
  text?: string
  href?: string
  src?: string
}

export const CANVAS_WIDTH = 1200

export interface WebsiteDocument {
  /** A complete, sanitized HTML page written by the generator. When present it is the whole site. */
  customHtml?: string
  theme?: WebsiteTheme
  sections?: WebsiteSection[]
  /** Free-form elements placed by the manual editor. Rendered after the sections, on a canvas. */
  elements?: CanvasElement[]
  /** Height in px of the free-form canvas. Only used when `elements` is present. */
  canvasHeight?: number
  /** Optional short note from an edit call explaining what changed - not part of the rendered page. */
  changeSummary?: string
}

export interface StorePackageData {
  id: string
  name: string
  description: string | null
  priceCents: number
  /** Shown crossed out next to the price when higher than priceCents. */
  compareAtCents?: number | null
  /** Short label on the card, e.g. "Best value". */
  badge?: string | null
  imageUrl: string | null
  featured: boolean
  categoryId?: string | null
  /** Set on subpackages (options) - they render inside their main package's card. */
  parentId?: string | null
  visible?: boolean
  /** Total sales allowed across all buyers. null means unlimited. */
  globalLimit?: number | null
  /** Completed purchases so far. Used with globalLimit to show "Sold out" or "N left". */
  soldCount?: number
}

export interface StoreCategoryData {
  id: string
  name: string
  /** false hides the category and everything in it. Defaults to shown. */
  visible?: boolean
}

export interface ServerInfoData {
  serverName: string | null
  javaIp: string | null
  bedrockIp: string | null
  version: string | null
  discordInvite: string | null
  votingLinks: Array<{ siteName: string; url: string }> | null
  staff: Array<{ name: string; role: string; imageUrl?: string }> | null
}

export interface LiveServerStatus {
  online: boolean
  playersOnline: number | null
  playersMax: number | null
  version: string | null
  unavailable: boolean
}

export interface RenderContext {
  storePackages?: StorePackageData[]
  storeCategories?: StoreCategoryData[]
  /** One of the keys in src/lib/store-templates.ts. Unknown values fall back to classic. */
  storeTemplate?: string | null
  /** True once the owner finished Stripe payout setup; Buy buttons only appear then. */
  storePayoutsReady?: boolean
  /** Where Buy buttons point, e.g. https://lumenbuild.net (the app that starts checkout). */
  storeBuyBaseUrl?: string
  tebexStoreUrl?: string | null
  serverInfo?: ServerInfoData | null
  /** Omitted entirely in the builder preview (no live network calls per keystroke there) - only
   * the public /sites/[subdomain] route fetches this server-side and passes it in. */
  serverStatus?: LiveServerStatus | null
  /** Owner preview inside the shop editor: Buy buttons are shown but do not go to checkout. */
  previewMode?: boolean
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderSection(section: WebsiteSection, ctx: RenderContext): string {
  const props = section.props ?? {}

  switch (section.type) {
    case 'nav':
      return `<nav class="lb-nav"><div class="lb-nav-brand">${escapeHtml(props.title ?? ctx.serverInfo?.serverName ?? 'Server')}</div></nav>`

    case 'hero':
      return `<section class="lb-hero">
        <h1>${escapeHtml(props.heading ?? ctx.serverInfo?.serverName ?? 'Welcome')}</h1>
        ${props.subheading ? `<p>${escapeHtml(props.subheading)}</p>` : ''}
        ${props.ctaText ? `<a class="lb-btn" href="#">${escapeHtml(props.ctaText)}</a>` : ''}
      </section>`

    case 'serverInfo':
      return `<section class="lb-section">
        <h2>Server Info</h2>
        <p>${escapeHtml(props.description ?? ctx.serverInfo?.version ?? '')}</p>
      </section>`

    case 'serverStatus': {
      const javaIp = ctx.serverInfo?.javaIp
      const status = ctx.serverStatus

      let statusLine: string
      if (!javaIp) {
        statusLine = ''
      } else if (status === undefined) {
        // Builder preview: no live network call happens per keystroke there - honest, not faked.
        statusLine = '<p class="lb-muted">Live status appears once this site is published.</p>'
      } else if (!status || status.unavailable) {
        statusLine = '<p class="lb-muted">Status is temporarily unavailable - try again shortly.</p>'
      } else if (!status.online) {
        statusLine = '<p class="lb-status-offline">● Offline</p>'
      } else {
        statusLine = `<p class="lb-status-online">● Online${
          status.playersOnline !== null && status.playersMax !== null
            ? ` — ${status.playersOnline}/${status.playersMax} players`
            : ''
        }</p>${status.version ? `<p class="lb-muted">${escapeHtml(status.version)}</p>` : ''}`
      }

      return `<section class="lb-section lb-status">
        <h2>Server Status</h2>
        ${javaIp ? `<p class="lb-ip">${escapeHtml(javaIp)}</p>` : ''}
        ${statusLine}
      </section>`
    }

    case 'store': {
      return renderStoreSection(String(props.heading ?? 'Store'), ctx)
    }

    case 'voting': {
      const links = ctx.serverInfo?.votingLinks ?? []
      return `<section class="lb-section">
        <h2>${escapeHtml(props.heading ?? 'Vote For Us')}</h2>
        ${
          links.length > 0
            ? `<div class="lb-vote-list">${links
                .map((link) => `<a class="lb-btn lb-btn-small" href="${escapeHtml(link.url)}" target="_blank" rel="noopener">${escapeHtml(link.siteName)}</a>`)
                .join('')}</div>`
            : ''
        }
      </section>`
    }

    case 'staff': {
      const staff = ctx.serverInfo?.staff ?? []
      return `<section class="lb-section">
        <h2>${escapeHtml(props.heading ?? 'Staff Team')}</h2>
        ${
          staff.length > 0
            ? `<div class="lb-staff-grid">${staff
                .map(
                  (member) => `<div class="lb-staff-card">
                    ${member.imageUrl ? `<img src="${escapeHtml(member.imageUrl)}" alt="" />` : '<div class="lb-staff-avatar"></div>'}
                    <div><strong>${escapeHtml(member.name)}</strong><span>${escapeHtml(member.role)}</span></div>
                  </div>`,
                )
                .join('')}</div>`
            : '<p class="lb-muted">No staff members added yet.</p>'
        }
      </section>`
    }

    case 'discord':
      return ctx.serverInfo?.discordInvite
        ? `<section class="lb-section lb-discord">
            <h2>${escapeHtml(props.heading ?? 'Join our Discord')}</h2>
            <a class="lb-btn" href="${escapeHtml(ctx.serverInfo.discordInvite)}" target="_blank" rel="noopener">${escapeHtml(props.buttonText ?? 'Join Discord')}</a>
          </section>`
        : `<section class="lb-section lb-discord"><p class="lb-muted">No Discord invite configured yet.</p></section>`

    case 'faq': {
      const items = Array.isArray(props.items) ? (props.items as Array<{ question: string; answer: string }>) : []
      return `<section class="lb-section">
        <h2>${escapeHtml(props.heading ?? 'FAQ')}</h2>
        ${items.map((item) => `<details><summary>${escapeHtml(item.question)}</summary><p>${escapeHtml(item.answer)}</p></details>`).join('')}
      </section>`
    }

    case 'footer':
      return `<footer class="lb-footer">${escapeHtml(props.text ?? `© ${new Date().getFullYear()} ${ctx.serverInfo?.serverName ?? ''}`)}</footer>`

    default:
      // Unknown section type from the AI - render nothing rather than break the whole preview.
      return ''
  }
}

function renderElement(el: CanvasElement, primary: string): string {
  const box = `left:${Number(el.x) || 0}px;top:${Number(el.y) || 0}px;width:${Number(el.width) || 0}px;height:${Number(el.height) || 0}px`
  const text = escapeHtml(el.text ?? '')
  switch (el.kind) {
    case 'heading':
      return `<h2 class="lb-el" style="${box};font-size:${Math.max(16, Math.round((Number(el.height) || 40) * 0.6))}px;margin:0">${text}</h2>`
    case 'text':
      return `<p class="lb-el" style="${box};margin:0">${text}</p>`
    case 'button':
      return `<a class="lb-el lb-btn" style="${box};display:flex;align-items:center;justify-content:center;margin:0;background:${primary}" href="${escapeHtml(el.href || '#')}">${text}</a>`
    case 'image':
      return el.src ? `<img class="lb-el" style="${box};object-fit:cover" src="${escapeHtml(el.src)}" alt="" />` : ''
    case 'box':
      return `<div class="lb-el lb-box" style="${box}"></div>`
    default:
      return ''
  }
}


function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

// How many of a limited package are still for sale. null means there is no limit.
function remainingFor(pkg: StorePackageData): number | null {
  if (pkg.globalLimit === null || pkg.globalLimit === undefined) return null
  return Math.max(0, pkg.globalLimit - (pkg.soldCount ?? 0))
}

function isSoldOut(pkg: StorePackageData): boolean {
  return remainingFor(pkg) === 0
}

function renderPriceBlock(pkg: StorePackageData, cls: string): string {
  const was = pkg.compareAtCents && pkg.compareAtCents > pkg.priceCents ? pkg.compareAtCents : null
  const save = was ? Math.round(((was - pkg.priceCents) / was) * 100) : 0
  return `<div class="${cls}">${was ? `<s class="lb-pkg-was">${formatPrice(was)}</s>` : ''}${formatPrice(pkg.priceCents)}${
    was ? `<span class="lb-pkg-save">Save ${save}%</span>` : ''
  }</div>`
}

function renderBadge(pkg: StorePackageData): string {
  return pkg.badge ? `<span class="lb-badge">${escapeHtml(pkg.badge)}</span>` : ''
}

function renderPkgImage(pkg: StorePackageData, cls: string): string {
  return isSafeHttpsUrl(pkg.imageUrl)
    ? `<img class="${cls}" src="${escapeHtml(pkg.imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : ''
}

// The buy control for one package: a Buy button, a sold-out tag, or nothing when payouts are not set up.
// Preview mode shows the button without a link, so the owner can see it but cannot start a checkout.
function renderBuyControl(pkg: StorePackageData, ctx: RenderContext, extraClass = ''): string {
  if (isSoldOut(pkg)) return `<span class="lb-soldout">Sold out</span>`
  const left = remainingFor(pkg)
  const leftTag = left !== null && left > 0 && left <= 5 ? `<span class="lb-left">${left} left</span>` : ''
  if (ctx.previewMode) {
    return `<span class="lb-btn lb-buy lb-buy-preview ${extraClass}" title="Checkout works on your live site">Buy</span>${leftTag}`
  }
  if (!ctx.storePayoutsReady || !ctx.storeBuyBaseUrl || pkg.priceCents < 50) return ''
  return `<a class="lb-btn lb-buy ${extraClass}" href="${escapeHtml(ctx.storeBuyBaseUrl)}/api/store/buy/${escapeHtml(pkg.id)}">Buy</a>${leftTag}`
}

function renderStorePackageOptions(subs: StorePackageData[], ctx: RenderContext): string {
  if (subs.length === 0) return ''
  return `<ul class="lb-pkg-options">${subs
    .map(
      (sub) =>
        `<li><span class="lb-opt-name">${escapeHtml(sub.name)}</span>${renderPriceBlock(sub, 'lb-opt-price')}${renderBuyControl(
          sub,
          ctx,
          'lb-buy-small',
        )}</li>`,
    )
    .join('')}</ul>`
}

// Builds the storefront for the three templates (see src/lib/store-templates.ts). Packages are
// grouped by category; options appear inside their main package. Hidden categories are left out.
function renderStoreSection(heading: string, ctx: RenderContext): string {
  const template = normalizeStoreTemplate(ctx.storeTemplate)
  const allCategories = ctx.storeCategories ?? []
  const hidden = new Set(allCategories.filter((cat) => cat.visible === false).map((cat) => cat.id))
  const categories = allCategories.filter((cat) => !hidden.has(cat.id))
  const all = (ctx.storePackages ?? []).filter((pkg) => pkg.id && pkg.visible !== false)
  const mains = all.filter((pkg) => !pkg.parentId)
  const subsOf = (id: string) => all.filter((pkg) => pkg.parentId === id)

  const groups = categories
    .map((cat) => ({ id: cat.id, name: cat.name, items: mains.filter((pkg) => pkg.categoryId === cat.id) }))
    .filter((group) => group.items.length > 0)
  const known = new Set(categories.map((cat) => cat.id))
  const loose = mains.filter((pkg) => !hidden.has(pkg.categoryId ?? '') && (!pkg.categoryId || !known.has(pkg.categoryId)))
  if (loose.length > 0) groups.push({ id: 'more', name: 'More', items: loose })

  if (groups.length === 0) {
    return `<section class="lb-section lb-store lb-store-${template}">
        <h2>${escapeHtml(heading)}</h2>
        <p class="lb-muted">No store packages yet. Add some in your shop editor.</p>
      </section>`
  }

  const card = (pkg: StorePackageData) => `<div class="lb-pkg${pkg.featured ? ' lb-pkg-featured' : ''}${isSoldOut(pkg) ? ' lb-pkg-soldout' : ''}">
        ${renderPkgImage(pkg, 'lb-pkg-img')}
        ${renderBadge(pkg)}
        <h3>${escapeHtml(pkg.name)}</h3>
        ${pkg.description ? `<p>${escapeHtml(pkg.description)}</p>` : ''}
        ${renderStorePackageOptions(subsOf(pkg.id), ctx)}
        ${renderPriceBlock(pkg, 'lb-pkg-price')}
        ${renderBuyControl(pkg, ctx)}
      </div>`

  const row = (pkg: StorePackageData) => `<div class="lb-row${pkg.featured ? ' lb-row-featured' : ''}">
        ${renderPkgImage(pkg, 'lb-row-img')}
        <div class="lb-row-info">
          ${renderBadge(pkg)}
          <strong>${escapeHtml(pkg.name)}</strong>
          ${pkg.description ? `<small>${escapeHtml(pkg.description)}</small>` : ''}
          ${renderStorePackageOptions(subsOf(pkg.id), ctx)}
        </div>
        <div class="lb-row-side">${renderPriceBlock(pkg, 'lb-pkg-price')}${renderBuyControl(pkg, ctx)}</div>
      </div>`

  if (template === 'sidebar') {
    const nav = groups.map((g) => `<a href="#lb-cat-${escapeHtml(g.id)}">${escapeHtml(g.name)}</a>`).join('')
    const body = groups
      .map(
        (g) => `<div class="lb-shop-group" id="lb-cat-${escapeHtml(g.id)}">
          <h3>${escapeHtml(g.name)}</h3>
          <div class="lb-store-grid">${g.items.map(card).join('')}</div>
        </div>`,
      )
      .join('')
    return `<section class="lb-section lb-store lb-store-sidebar">
        <h2>${escapeHtml(heading)}</h2>
        <div class="lb-shop-layout">
          <nav class="lb-shop-nav">${nav}</nav>
          <div class="lb-shop-main">${body}</div>
        </div>
      </section>`
  }

  if (template === 'minimal') {
    const body = groups
      .map((g) => `<div class="lb-shop-group"><h3>${escapeHtml(g.name)}</h3>${g.items.map(row).join('')}</div>`)
      .join('')
    return `<section class="lb-section lb-store lb-store-minimal">
        <h2>${escapeHtml(heading)}</h2>
        ${body}
      </section>`
  }

  const body = groups
    .map((g) => `<div class="lb-shop-group"><h3>${escapeHtml(g.name)}</h3><div class="lb-store-grid">${g.items.map(card).join('')}</div></div>`)
    .join('')
  return `<section class="lb-section lb-store lb-store-classic">
        <h2>${escapeHtml(heading)}</h2>
        ${body}
      </section>`
}

// Fonts the generator may pick. Each is loaded from Google Fonts; anything else falls back to the system font.
const FONT_FAMILIES: Record<string, string> = {
  'Inter': 'Inter:wght@400;600;700;800',
  'Space Grotesk': 'Space+Grotesk:wght@400;600;700',
  'Poppins': 'Poppins:wght@400;600;700;800',
  'Montserrat': 'Montserrat:wght@400;600;700;800',
  'Rajdhani': 'Rajdhani:wght@500;600;700',
  'Orbitron': 'Orbitron:wght@500;700;900',
}

function resolveFont(requested: string | undefined): { css: string; link: string | null } {
  const match = Object.keys(FONT_FAMILIES).find((name) => requested?.trim().toLowerCase() === name.toLowerCase())
  if (!match) return { css: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', link: null }
  return {
    css: `"${match}", sans-serif`,
    link: `https://fonts.googleapis.com/css2?family=${FONT_FAMILIES[match]}&display=swap`,
  }
}

export function renderWebsiteHtml(document: WebsiteDocument | null | undefined, ctx: RenderContext = {}): string {
  if (typeof document?.customHtml === 'string' && document.customHtml.trim()) {
    return sanitizeSiteHtml(document.customHtml)
  }
  const theme = document?.theme ?? {}
  const sections = Array.isArray(document?.sections) ? document!.sections! : []
  const elements = Array.isArray(document?.elements) ? document!.elements! : []
  const primary = theme.primaryColor || '#7b3ff2'
  const background = theme.backgroundColor || '#07060b'
  const resolvedFont = resolveFont(theme.font)
  const font = resolvedFont.css

  let body = sections.length
    ? sections.map((section) => renderSection(section, ctx)).join('\n')
    : elements.length
      ? ''
      : '<section class="lb-section lb-empty"><p>Describe your server in the chat to generate this site.</p></section>'

  if (elements.length) {
    const height = Math.max(200, Number(document?.canvasHeight) || 800)
    body += `\n<div class="lb-canvas" style="position:relative;width:100%;max-width:${CANVAS_WIDTH}px;height:${height}px;margin:0 auto">${elements
      .map((el) => renderElement(el, primary))
      .join('')}</div>`
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
${resolvedFont.link ? `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n<link rel="stylesheet" href="${resolvedFont.link}" />` : ''}
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: ${font}; background: ${background}; color: #f5f0ff; line-height: 1.5; }
  .lb-nav { padding: 16px 24px; font-weight: 700; border-bottom: 1px solid rgba(255,255,255,0.08); }
  .lb-hero { padding: 72px 24px; text-align: center; }
  .lb-hero h1 { font-size: 36px; margin: 0 0 12px; }
  .lb-hero p { color: rgba(245,240,255,0.7); max-width: 520px; margin: 0 auto 24px; }
  .lb-section { padding: 48px 24px; max-width: 880px; margin: 0 auto; }
  .lb-section h2 { font-size: 22px; margin-bottom: 16px; }
  .lb-muted { color: rgba(245,240,255,0.55); font-size: 14px; }
  .lb-ip { font-family: monospace; font-size: 15px; background: rgba(255,255,255,0.06); display: inline-block; padding: 6px 12px; border-radius: 6px; margin-bottom: 10px; }
  .lb-status-online { color: #3fcf8e; font-weight: 600; }
  .lb-status-offline { color: #877d98; font-weight: 600; }
  .lb-btn { display: inline-block; background: ${primary}; color: #fff; padding: 12px 24px; border-radius: 8px; font-weight: 600; text-decoration: none; }
  .lb-btn-small { padding: 8px 16px; font-size: 13px; margin-right: 8px; }
  .lb-store-grid, .lb-staff-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; margin-bottom: 20px; }
  .lb-shop-group { margin-bottom: 28px; }
  .lb-shop-group h3 { margin: 0 0 12px; font-size: 18px; }
  .lb-pkg-options { list-style: none; padding: 0; margin: 10px 0 0; font-size: 13px; color: #b6adc5; }
  .lb-pkg-options li { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; border-top: 1px solid rgba(255,255,255,0.06); }
  .lb-store-classic .lb-pkg, .lb-store-sidebar .lb-pkg { display: flex; flex-direction: column; border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 18px; background: rgba(255,255,255,0.03); }
  .lb-store-classic .lb-pkg-price, .lb-store-sidebar .lb-pkg-price { margin-top: auto; padding-top: 12px; font-size: 20px; font-weight: 700; color: #f5f0ff; }
  .lb-pkg-featured { border-color: rgba(123,63,242,0.6) !important; box-shadow: 0 0 0 1px rgba(123,63,242,0.3); }
  .lb-shop-layout { display: grid; grid-template-columns: 200px 1fr; gap: 24px; align-items: start; }
  .lb-shop-nav { display: flex; flex-direction: column; gap: 6px; position: sticky; top: 16px; }
  .lb-shop-nav a { padding: 8px 12px; border-radius: 8px; color: #b6adc5; text-decoration: none; background: rgba(255,255,255,0.03); }
  .lb-shop-nav a:hover { color: #f5f0ff; background: rgba(123,63,242,0.2); }
  .lb-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 14px 0; border-bottom: 1px solid rgba(255,255,255,0.08); }
  .lb-row-info small { display: block; color: #877d98; margin-top: 4px; }
  .lb-buy { margin-top: 10px; align-self: flex-start; }
  .lb-row .lb-pkg-price { font-size: 18px; font-weight: 700; white-space: nowrap; }
  .lb-pkg-img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 10px; margin-bottom: 12px; background: rgba(255,255,255,0.04); }
  .lb-row-img { width: 56px; height: 56px; object-fit: cover; border-radius: 10px; flex-shrink: 0; background: rgba(255,255,255,0.04); }
  .lb-row-side { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
  .lb-badge { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: #fff; background: ${primary}; padding: 3px 9px; border-radius: 999px; margin-bottom: 8px; }
  .lb-pkg-was { color: #877d98; font-weight: 500; font-size: 0.85em; margin-right: 6px; }
  .lb-pkg-save { display: inline-block; margin-left: 8px; font-size: 12px; color: #3fcf8e; font-weight: 700; }
  .lb-soldout { display: inline-block; font-weight: 700; color: #ff8a8a; border: 1px solid rgba(255,138,138,0.4); padding: 8px 14px; border-radius: 8px; margin-top: 10px; align-self: flex-start; }
  .lb-left { display: block; font-size: 12px; color: #f5c46b; margin-top: 6px; }
  .lb-buy-preview { opacity: 0.8; cursor: default; }
  .lb-buy-small { padding: 4px 10px; font-size: 12px; margin: 0 0 0 8px; }
  .lb-pkg-soldout { opacity: 0.7; }
  .lb-opt-name { flex: 1; }
  .lb-opt-price { font-weight: 600; color: #f5f0ff; white-space: nowrap; }
  .lb-pkg-options li { align-items: center; }
  @media (max-width: 720px) { .lb-shop-layout { grid-template-columns: 1fr; } .lb-shop-nav { position: static; flex-direction: row; flex-wrap: wrap; } }
  .lb-pkg, .lb-staff-card { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 16px; }
  .lb-pkg-featured { border-color: ${primary}; }
  .lb-pkg-price { margin-top: 10px; font-weight: 700; color: ${primary}; }
  .lb-staff-card { display: flex; align-items: center; gap: 12px; }
  .lb-staff-card img, .lb-staff-avatar { width: 40px; height: 40px; border-radius: 50%; background: rgba(255,255,255,0.1); object-fit: cover; }
  .lb-staff-card span { display: block; font-size: 12px; color: rgba(245,240,255,0.6); }
  details { margin-bottom: 10px; }
  summary { cursor: pointer; font-weight: 600; }
  .lb-footer { padding: 24px; text-align: center; font-size: 13px; color: rgba(245,240,255,0.5); border-top: 1px solid rgba(255,255,255,0.08); }
  .lb-empty { text-align: center; padding: 120px 24px; color: rgba(245,240,255,0.5); }
  .lb-el { position: absolute; box-sizing: border-box; overflow: hidden; }
  .lb-box { border: 1px dashed rgba(255,255,255,0.15); border-radius: 10px; }
  @media (max-width: 720px) { .lb-canvas { max-width: 100%; } }
</style>
</head>
<body>
${body}
</body>
</html>`
}
