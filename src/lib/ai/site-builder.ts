// Builds a multi-page site in stages: one planning call decides the pages and a shared design
// system, then one call writes each page. Every call is a real AI call, so credits are charged from
// the actual tokens each one used, summed across the build.
import { callAiProvider, WEBSITE_PAGE_SYSTEM_PROMPT, WEBSITE_PLAN_SYSTEM_PROMPT, type AiCallResult } from '@/lib/ai/service'
import { sanitizeSiteHtml } from '@/lib/html-sanitize'
import { AiUsageKind } from '@prisma/client'

export interface PlannedPage {
  slug: string
  title: string
  purpose: string
}

export interface SitePlan {
  brief: string
  designSystem: string
  pages: PlannedPage[]
}

export interface BuiltSitePage {
  slug: string
  title: string
  html: string
}

export interface BuildSiteResult {
  content: string
  promptTokens: number
  completionTokens: number
  model: string
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export function normalizePlan(raw: unknown, pageLimit: number): SitePlan {
  const data = raw as Partial<SitePlan> | null
  const seen = new Set<string>()
  const pages: PlannedPage[] = []
  for (const page of Array.isArray(data?.pages) ? data!.pages! : []) {
    const slug = page.slug === 'home' || page.slug === '' ? '' : slugify(String(page.slug ?? page.title ?? ''))
    if (seen.has(slug)) continue
    seen.add(slug)
    pages.push({ slug, title: String(page.title ?? 'Page'), purpose: String(page.purpose ?? '') })
  }
  // The home page always comes first and always exists.
  if (!pages.some((p) => p.slug === '')) pages.unshift({ slug: '', title: 'Home', purpose: 'Main landing page' })
  pages.sort((a, b) => (a.slug === '' ? -1 : b.slug === '' ? 1 : 0))
  return {
    brief: String(data?.brief ?? ''),
    designSystem: String(data?.designSystem ?? ''),
    pages: pages.slice(0, Math.max(1, pageLimit)),
  }
}

export async function buildMultiPageSite(params: {
  prompt: string
  modelKey: string
  pageLimit: number
}): Promise<BuildSiteResult> {
  let promptTokens = 0
  let completionTokens = 0
  let model = ''
  const track = (r: AiCallResult) => {
    promptTokens += r.promptTokens
    completionTokens += r.completionTokens
    model = r.model
    return r
  }

  const planCall = track(
    await callAiProvider({
      kind: AiUsageKind.GENERATE,
      systemPrompt: WEBSITE_PLAN_SYSTEM_PROMPT,
      userPrompt: `Page limit for this site: ${params.pageLimit}.\n\nRequest:\n${params.prompt}`,
      modelKey: params.modelKey,
    }),
  )
  const plan = normalizePlan(JSON.parse(planCall.content), params.pageLimit)

  const navLinks = plan.pages.map((p) => ({ title: p.title, href: p.slug ? `/page/${p.slug}` : '/page/' }))
  const built: BuiltSitePage[] = []
  for (const page of plan.pages) {
    const pageCall = track(
      await callAiProvider({
        kind: AiUsageKind.GENERATE,
        systemPrompt: WEBSITE_PAGE_SYSTEM_PROMPT,
        userPrompt: JSON.stringify({
          request: params.prompt,
          brief: plan.brief,
          designSystem: plan.designSystem,
          navigation: navLinks,
          thisPage: page,
        }),
        modelKey: params.modelKey,
      }),
    )
    const parsed = JSON.parse(pageCall.content) as { html?: unknown }
    const html = typeof parsed.html === 'string' ? sanitizeSiteHtml(parsed.html) : ''
    if (!html.trim()) throw new Error(`Page "${page.title}" came back empty`)
    built.push({ slug: page.slug, title: page.title, html })
  }

  const home = built.find((p) => p.slug === '') ?? built[0]
  return {
    content: JSON.stringify({
      customHtml: home.html,
      pages: built,
      changeSummary: `Built a ${built.length}-page site: ${built.map((p) => p.title).join(', ')}.`,
    }),
    promptTokens,
    completionTokens,
    model,
  }
}
