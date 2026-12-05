// Multi-page sites: each page is stored in the version's `pages` list, and links inside the pages use
// /page/<slug>. When a page is served, those links are rewritten to the site's real address.
export interface StoredPage {
  slug: string
  title: string
  html: string
}

export function storedPages(content: unknown): StoredPage[] {
  const pages = (content as { pages?: unknown } | null)?.pages
  if (!Array.isArray(pages)) return []
  return pages.filter(
    (p): p is StoredPage => typeof p?.slug === 'string' && typeof p?.html === 'string' && typeof p?.title === 'string',
  )
}

export function rewritePageLinks(html: string, subdomain: string): string {
  return html.replace(/href="\/page\/([a-z0-9-]*)"/g, (_m, slug: string) => `href="/sites/${subdomain}/${slug}"`)
}
