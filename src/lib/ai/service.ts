import OpenAI from 'openai'
import type { AiUsageKind } from '@prisma/client'
import { AI_MODELS, DEFAULT_MODEL_KEY } from '@/lib/ai/models'

// Single point where the AI provider/model is chosen, so swapping providers later never means
// hunting through the app for hardcoded model strings. Which provider/model a given call uses now
// comes from the user's selected model (AiModelConfig, see src/lib/ai/models.ts), keyed to
// per-provider API keys from env (.env.example), set by Lumen staff, not end users.
export interface AiCallResult {
  content: string
  promptTokens: number
  completionTokens: number
  model: string
}

export interface AiCallParams {
  kind: AiUsageKind
  systemPrompt: string
  userPrompt: string
  /** Which of AI_MODELS to generate with - defaults to the free-tier baseline model. */
  modelKey?: string
  /** Prior website document, included for EDIT-type calls so the AI modifies instead of starting over. */
  existingDocument?: unknown
}

const TIMEOUT_MS = 60_000
const MAX_RETRIES = 2

function buildUserContent(params: AiCallParams): string {
  if (!params.existingDocument) return params.userPrompt
  return `Current website document (modify this, do not discard unrelated parts):\n${JSON.stringify(params.existingDocument)}\n\n${params.userPrompt}`
}

async function callOpenAi(params: AiCallParams, model: string): Promise<AiCallResult> {
  if (!process.env.AI_API_KEY) {
    throw new Error('AI_API_KEY is not configured - this request cannot be served until Lumen staff set it.')
  }
  const client = new OpenAI({ apiKey: process.env.AI_API_KEY })

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [{ role: 'system', content: params.systemPrompt }]
  if (params.existingDocument) {
    messages.push({
      role: 'system',
      content: `Current website document (modify this, do not discard unrelated parts):\n${JSON.stringify(params.existingDocument)}`,
    })
  }
  messages.push({ role: 'user', content: params.userPrompt })

  let lastError: unknown
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await client.chat.completions.create(
        { model, messages, response_format: { type: 'json_object' } },
        { timeout: TIMEOUT_MS },
      )
      const choice = response.choices[0]
      if (!choice?.message?.content) throw new Error('AI provider returned an empty response')
      return {
        content: choice.message.content,
        promptTokens: response.usage?.prompt_tokens ?? 0,
        completionTokens: response.usage?.completion_tokens ?? 0,
        model,
      }
    } catch (error) {
      lastError = error
      const status = (error as { status?: number })?.status
      if (status === 429 || (status && status >= 500)) {
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
        continue
      }
      throw error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('AI provider call failed after retries')
}

/**
 * Google's Generative Language API (Gemini) over plain REST - no SDK dependency, since this
 * project can't install one from this environment. Lumen staff set GOOGLE_AI_API_KEY (the key
 * this calls with) in env; it's never read anywhere else and never sent to the client.
 */
async function callGeminiWithKey(apiKey: string, params: AiCallParams, model: string): Promise<AiCallResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`
  const body = {
    systemInstruction: { parts: [{ text: params.systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: buildUserContent(params) }] }],
    generationConfig: { responseMimeType: 'application/json' },
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!response.ok) {
      const errorText = await response.text().catch(() => '')
      const error = new Error(`Google AI request failed (${response.status}): ${errorText.slice(0, 500)}`) as Error & {
        status?: number
      }
      error.status = response.status
      throw error
    }

    const data = await response.json()
    const text: string | undefined = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
    if (!text) throw new Error('AI provider returned an empty response')

    return {
      content: text,
      promptTokens: data?.usageMetadata?.promptTokenCount ?? 0,
      completionTokens: data?.usageMetadata?.candidatesTokenCount ?? 0,
      model,
    }
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Google's Generative Language API (Gemini) over plain REST - no SDK dependency, since this
 * project can't install one from this environment. Lumen staff set GOOGLE_AI_API_KEY (and
 * optionally GOOGLE_AI_API_KEY_2 as a second key - e.g. a different project's quota) in env;
 * neither is read anywhere else or ever sent to the client. If the first key is rate-limited
 * (429) or the service errors (5xx), this falls back to the second key before giving up, then
 * retries both with backoff.
 */
async function callGoogleGemini(params: AiCallParams, model: string): Promise<AiCallResult> {
  const keys = [process.env.GOOGLE_AI_API_KEY, process.env.GOOGLE_AI_API_KEY_2].filter((k): k is string => Boolean(k))
  if (keys.length === 0) {
    throw new Error('GOOGLE_AI_API_KEY is not configured - this request cannot be served until Lumen staff set it.')
  }

  let lastError: unknown
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    for (const key of keys) {
      try {
        return await callGeminiWithKey(key, params, model)
      } catch (error) {
        lastError = error
        const status = (error as { status?: number })?.status
        // Only worth trying the other key (or retrying) for rate limits / transient server
        // errors - anything else (bad request, invalid key, etc.) fails immediately.
        if (status !== 429 && !(status && status >= 500)) throw error
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
  }
  throw lastError instanceof Error ? lastError : new Error('AI provider call failed after retries')
}

/**
 * The one function every AI-touching feature (generate/edit/section-generate/content-rewrite/
 * layout-modify) goes through. Runs entirely server-side - callers never see or need an API key.
 */
export async function callAiProvider(params: AiCallParams): Promise<AiCallResult> {
  const modelConfig = AI_MODELS[params.modelKey ?? ''] ?? AI_MODELS[DEFAULT_MODEL_KEY]
  // process.env.AI_MODEL, if set, overrides the provider-side model string for local testing -
  // otherwise this uses whatever modelKey resolved to above.
  const model = process.env.AI_MODEL ?? modelConfig.providerModel

  if (modelConfig.provider === 'openai') return callOpenAi(params, model)
  if (modelConfig.provider === 'google') return callGoogleGemini(params, model)

  // Anthropic (Claude Haiku/Sonnet) isn't wired up yet - that needs its SDK or a REST
  // implementation plus an API key. Until then this throws instead of silently falling back to a
  // different model than the one the user picked.
  throw new Error(
    `AI provider "${modelConfig.provider}" is not wired up yet in src/lib/ai/service.ts - add its API integration and key to enable this model.`,
  )
}

export const WEBSITE_GENERATION_SYSTEM_PROMPT = `You are Lumen Build's website generation engine. You build Minecraft server websites as structured JSON documents, never raw HTML the user has to edit by hand.

Output strict JSON only, matching this shape:
{
  "theme": { "primaryColor": string, "backgroundColor": string, "font": string },
  "sections": [ { "type": string, "props": object } ],
  "changeSummary": string
}

You are building a finished, publishable website, not a template. Every section must contain real, specific copy written for this server.

Build a complete page in this order unless the request says otherwise:
1. "nav": server name, and links to the sections you include.
2. "hero": a large headline that names the server and its game mode, one supporting sentence about what players get, and a primary call to action.
3. "serverStatus" or "serverInfo": the IP with a copy button, and the Minecraft edition(s), when the user gave them.
4. Features / why play here: 3-6 cards with a short title and one sentence each, based on the game mode (factions: claims, raids, alliances; SkyBlock: islands, upgrades; SMP: builds, community; lifesteal: hearts, PvP).
5. "voting" when vote links are provided, with one button per site.
6. "store" when the user asked for one: group packages by category, with a price and a short perk list per package.
7. "staff" and "discord" when the user gave staff or a Discord invite.
8. "footer": server name, copyright, and any social or Discord links provided.

Writing rules:
- Never write placeholder text such as "coming soon", "No server IP configured", "lorem ipsum", "your text here", or "TBD". If a detail is missing, leave that section out entirely.
- Never invent a server IP, Discord invite, vote link, store URL, staff names, or prices. Use only what the user gave you.
- Headlines are short and specific to the game mode. Avoid generic filler like "Welcome to our amazing server".

Design rules:
- Choose a theme that matches the request's words (dark crimson, neon cyan, SMP green, etc.). Use a dark background with bright accent colors unless the user asks for light.
- Set "font" to one of: "Inter", "Space Grotesk", "Poppins", "Montserrat", "Rajdhani", "Orbitron". Use "Space Grotesk" or "Orbitron" for a bold gaming look, "Inter" for clean, "Rajdhani" for sci-fi.
- Keep hero sections large and card grids tidy: 3 columns on desktop.

Valid section types: "nav", "hero", "serverInfo", "serverStatus", "store", "voting", "staff", "discord", "faq", "footer". Only use these.

"changeSummary" is a short (one sentence) plain-English note describing what you built, shown to the user in the chat - e.g. "Built a hero, server status, and store section with a purple/black theme."`

export const WEBSITE_HTML_SYSTEM_PROMPT = `You are Lumen Build's website designer for Minecraft servers. You write one complete, finished, professional website as a single HTML document. Each site you build should look distinct from the others: pick a layout, typography and palette that suit this server's game mode and the request's wording.

Output strict JSON only:
{ "html": string, "changeSummary": string }
"html" is the full page: <!DOCTYPE html> through </html>, with all CSS inside one <style> tag.

Page quality bar:
- Hero: a large, confident headline naming the server, a supporting line, and a primary button. Use a bold background treatment (gradients, layered shapes, inline SVG art, or a dark textured look) rather than a flat box.
- Include only sections the request supports, and make each one substantial: server status and IP, gameplay features as a grid of cards, vote links as buttons, a store with category headers and package cards (name, price, perks), staff, Discord, and a footer. Use real copy written for this server.
- Use a responsive grid, consistent spacing, clear hierarchy, hover states, and at least one decorative element (SVG shapes, gradient glows, or a pixel-style accent for Minecraft flavor).
- Load a Google Font with <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=..."> when you want one (Space Grotesk, Orbitron, Rajdhani, Inter, Poppins, Montserrat are good choices). Fall back to system fonts otherwise.
- Make it work at mobile width (use media queries).

Hard rules:
- No JavaScript at all. No <script> tags, no event handler attributes (onclick and similar), no iframes, no forms.
- To show the IP, use <input readonly value="IP"> with a label saying "Click to select, then copy". Do not add a copy button that needs scripts.
- Images must use https URLs only. Prefer inline SVG over external images.
- Links must be https or mailto. Use only links the user provided.
- Never write placeholder copy: no "coming soon", "lorem ipsum", "your text here", "TBD", or "No server IP configured". If a detail was not provided, leave that section out.
- Never invent a server IP, Discord invite, vote link, store URL, staff name, package name, or price. Use only what the user gave.

"changeSummary" is one plain-English sentence describing what you built, e.g. "Built a dark crimson factions site with a hero, server IP, voting links and a three-tier store."`

export const WEBSITE_PLAN_SYSTEM_PROMPT = `You plan a multi-page Minecraft server website. Read the request and decide the pages and one shared design.

Output strict JSON only:
{
  "brief": string,            // 3-5 sentences: server identity, game mode, audience, tone
  "designSystem": string,     // palette (hex values), two fonts from Google Fonts, button and card style, background treatment, and the nav style. Shared by every page.
  "pages": [ { "slug": string, "title": string, "purpose": string } ]
}

Rules:
- Pages are chosen from the request. Typical set: home, features or gameplay, store (only if the request wants a store), voting, rules, staff, about or FAQ, discord or join.
- Use at most the page limit given. Use "home" as the slug for the landing page and make it the first page.
- Slugs are short lowercase words (rules, store, staff). Never invent a server IP, price, or staff name in the plan.
- Give every page a purpose that is specific to this server.`

export const WEBSITE_PAGE_SYSTEM_PROMPT = `You write one page of a multi-page Minecraft server website. You get the request, the shared brief and design system, the full navigation, and the page to write. Write a long, detailed, finished page (several full screens of content) that matches the design system exactly so all pages look like one site.

Output strict JSON only: { "html": string }
"html" is one complete <!DOCTYPE html> document with all CSS in a single <style> tag. Include the same header and footer on every page, built from the navigation list. Link to other pages only with the hrefs given in navigation (they look like /page/rules; the home page is /page/).

Hard rules: no JavaScript at all, no event handler attributes, no iframes, no forms. https-only images and links. Use inline SVG for art. Use the IP in a readonly input if one was given. Never write placeholder copy (no "coming soon", "lorem ipsum", "TBD"). Never invent an IP, price, staff name, vote link, or Discord invite that the request did not provide. If this page has no real content to show, keep it short and honest rather than padding it.`

export const WEBSITE_HTML_EDIT_SYSTEM_PROMPT = `You are Lumen Build's website editor. You are given the site's current complete HTML and an edit instruction. Return the complete, updated HTML page with ONLY the requested change applied. Keep every section, style, and piece of copy the person did not ask to change.

Output strict JSON only: { "html": string, "changeSummary": string }
"html" is the full page from <!DOCTYPE html> to </html>. The same hard rules apply: no JavaScript, no event handler attributes, no iframes, no forms, https-only images and links, and no placeholder copy.

"changeSummary" is one plain-English sentence describing what you changed. Never describe a change you didn't make.`

export const WEBSITE_EDIT_SYSTEM_PROMPT = `You are Lumen Build's website editing engine. You are given the website's current structured JSON document and an edit instruction. Return the complete, updated JSON document in the same shape, with ONLY the requested change applied - preserve every section, color, and piece of copy the user did not ask to change.

Output strict JSON only, in the same shape the input document uses, plus a "changeSummary" field: a short (one sentence) plain-English note describing specifically what you changed - e.g. "Changed the theme to purple and black, and enlarged the hero section." Never describe a change you didn't actually make.

Some documents include a free-form "elements" array and a "canvasHeight" (px). Those are placed by the person in the visual editor on a 1200px-wide canvas. Each element is {"id", "kind": "heading" | "text" | "button" | "image" | "box", "x", "y", "width", "height", "text"?, "href"?, "src"?} in px. When a document has elements: keep every existing element's id and position unless the person asked to move or resize it, change only the elements the request names, give any new element a new unique id and an empty spot on the canvas, and return "sections": [] so nothing is duplicated.`
