// Shared types and small helpers for the shop editor. Kept apart from the components so the form and
// the editor can both import them without importing each other.

export interface EditorCategory {
  id: string
  name: string
  sortOrder: number
  visible: boolean
}

export interface EditorPackage {
  id: string
  name: string
  description: string
  priceCents: number
  compareAtCents: number | null
  badge: string
  imageUrl: string
  featured: boolean
  visible: boolean
  categoryId: string | null
  parentId: string | null
  sortOrder: number
  globalLimit: number | null
  soldCount: number
  deliveryCommands: string[]
}

/** What the package form sends. categoryId is only sent for main packages. */
export interface PackageValues {
  name: string
  description: string | null
  priceCents: number
  compareAtCents: number | null
  badge: string | null
  imageUrl: string | null
  featured: boolean
  visible: boolean
  globalLimit: number | null
  deliveryCommands: string[]
  categoryId?: string | null
}

export const BADGE_IDEAS = ['Best value', 'Popular', 'New', 'Sale']

/** "9.99" -> 999. Returns null for anything that is not a plain dollar amount. */
export function dollarsToCents(value: string): number | null {
  const trimmed = value.trim()
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(trimmed)) return null
  return Math.round(Number(trimmed) * 100)
}

export function centsToInput(cents: number | null | undefined): string {
  return cents === null || cents === undefined ? '' : (cents / 100).toFixed(2)
}

export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`
}

export function percentOff(priceCents: number, wasCents: number): number {
  return Math.round(((wasCents - priceCents) / wasCents) * 100)
}
