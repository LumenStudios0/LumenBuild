// Server tokens let the LumenBuild plugin, running on a Minecraft server, talk to LumenBuild for one site.
// The token is shown to the owner once; only its SHA-256 hash is stored.
import { createHash, randomBytes } from 'crypto'
import { db } from '@/lib/db'

export const SERVER_TOKEN_PREFIX = 'lbs_'

export function hashServerToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function newServerToken(): string {
  return SERVER_TOKEN_PREFIX + randomBytes(32).toString('hex')
}

/** Finds the website a plugin token belongs to, or null if the token is missing or wrong. */
export async function websiteForServerToken(authHeader: string | null) {
  const match = authHeader?.match(/^Bearer\s+(\S+)$/)
  if (!match || !match[1].startsWith(SERVER_TOKEN_PREFIX)) return null
  return db.website.findFirst({
    where: { serverTokenHash: hashServerToken(match[1]), published: true },
    select: { id: true, subdomain: true },
  })
}

/** Plain-text player names only: letters, digits and underscores, 3 to 16 characters. */
export const MINECRAFT_NAME_PATTERN = /^[A-Za-z0-9_]{3,16}$/
