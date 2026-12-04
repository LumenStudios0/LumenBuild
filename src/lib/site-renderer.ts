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
  imageUrl: string | null
  featured: boolean
  tebexPackageId: string | null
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
  tebexStoreUrl?: string | null
  serverInfo?: ServerInfoData | null
  /** Omitted entirely in the builder preview (no live network calls per keystroke there) - only
   * the public /sites/[subdomain] route fetches this server-side and passes it in. */
  serverStatus?: LiveServerStatus | null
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
        statusLine = '<p class="lb-muted">No server IP configured yet.</p>'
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
      const packages = ctx.storePackages?.filter((pkg) => pkg.id) ?? []
      return `<section class="lb-section">
        <h2>${escapeHtml(props.heading ?? 'Store')}</h2>
        ${
          packages.length > 0
            ? `<div class="lb-store-grid">${packages
                .map(
                  (pkg) => `<div class="lb-pkg${pkg.featured ? ' lb-pkg-featured' : ''}">
                    <h3>${escapeHtml(pkg.name)}</h3>
                    ${pkg.description ? `<p>${escapeHtml(pkg.description)}</p>` : ''}
                    <div class="lb-pkg-price">$${(pkg.priceCents / 100).toFixed(2)}</div>
                  </div>`,
                )
                .join('')}</div>`
            : ctx.tebexStoreUrl
              ? `<p class="lb-muted">Store packages sync from the connected Tebex store.</p>`
              : `<p class="lb-muted">No store packages yet - add some, or connect a Tebex store, in Server Settings.</p>`
        }
        ${ctx.tebexStoreUrl ? `<a class="lb-btn" href="${escapeHtml(ctx.tebexStoreUrl)}" target="_blank" rel="noopener">Visit Store</a>` : ''}
      </section>`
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
            : '<p class="lb-muted">No voting sites configured yet.</p>'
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

export function renderWebsiteHtml(document: WebsiteDocument | null | undefined, ctx: RenderContext = {}): string {
  const theme = document?.theme ?? {}
  const sections = Array.isArray(document?.sections) ? document!.sections! : []
  const elements = Array.isArray(document?.elements) ? document!.elements! : []
  const primary = theme.primaryColor || '#7b3ff2'
  const background = theme.backgroundColor || '#07060b'
  const font = theme.font || '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'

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
