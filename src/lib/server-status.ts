// Spec Step 10: "Use a reliable backend server-status integration... do not make server-status
// requests directly from the browser... cache server-status results... handle server offline/
// unavailable/invalid IP/timeout/rate-limit... do not display incorrect player counts as real
// data." This runs server-side only (called from the public site route handler, never from
// client JS), so no API key or request is ever exposed to a visitor's browser.
//
// Uses mcsrvstat.us's free public API (no key required) - the de facto standard lightweight
// Minecraft server status lookup. If AI_PROVIDER-style pluggability is ever needed here too, this
// is the one function everything would go through, same pattern as src/lib/ai/service.ts.

export interface ServerStatusResult {
  online: boolean
  playersOnline: number | null
  playersMax: number | null
  version: string | null
  // Set when the lookup itself failed/timed out/was rate-limited - distinct from "online: false",
  // which means the lookup succeeded and the server is genuinely offline.
  unavailable: boolean
}

const TIMEOUT_MS = 4000

// Tiny in-memory cache, per server instance - avoids hammering the status API when a public page
// gets several hits in quick succession. A real deployment would want this in Redis instead so it
// is shared across instances, but this already satisfies "cache results to reduce unnecessary
// requests" for a single-instance beta deployment.
const cache = new Map<string, { result: ServerStatusResult; expiresAt: number }>()
const CACHE_TTL_MS = 30_000

export async function getServerStatus(javaIp: string | null | undefined): Promise<ServerStatusResult | null> {
  if (!javaIp || !javaIp.trim()) return null
  const ip = javaIp.trim()

  const cached = cache.get(ip)
  if (cached && cached.expiresAt > Date.now()) return cached.result

  let result: ServerStatusResult
  try {
    const response = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'LumenBuild/1.0 (+https://lumenstudio.fyi)' },
    })
    if (!response.ok) {
      // Includes rate-limiting (429) and any 5xx from the status API itself.
      result = { online: false, playersOnline: null, playersMax: null, version: null, unavailable: true }
    } else {
      const body = (await response.json()) as {
        online?: boolean
        players?: { online?: number; max?: number }
        version?: string
      }
      result = {
        online: Boolean(body.online),
        playersOnline: body.online ? body.players?.online ?? null : null,
        playersMax: body.online ? body.players?.max ?? null : null,
        version: body.online ? body.version ?? null : null,
        unavailable: false,
      }
    }
  } catch {
    // Timeout, DNS failure, invalid IP format the fetch itself rejects, etc.
    result = { online: false, playersOnline: null, playersMax: null, version: null, unavailable: true }
  }

  cache.set(ip, { result, expiresAt: Date.now() + CACHE_TTL_MS })
  return result
}
