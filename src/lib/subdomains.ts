import { db } from '@/lib/db'

/**
 * Turns a website name into a unique subdomain slug (e.g. "SkyWars Network!" -> "skywars-network",
 * or "skywars-network-2" if that's taken). Published at <slug>.<PUBLIC_WEBSITE_DOMAIN>.
 */
export async function slugifyToSubdomain(name: string): Promise<string> {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'server'

  let candidate = base
  let suffix = 1
  // Small collision space in practice, but loop rather than assume the first attempt is free.
  while (await db.website.findUnique({ where: { subdomain: candidate }, select: { id: true } })) {
    suffix += 1
    candidate = `${base}-${suffix}`
  }
  return candidate
}
