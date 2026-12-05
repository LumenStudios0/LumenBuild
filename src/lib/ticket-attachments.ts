// Rules for files attached to support tickets. Kept small on purpose: screenshots, project archives and
// plain config files. Anything executable is refused.
export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024
export const MAX_ATTACHMENTS_PER_SUBMIT = 5

const ALLOWED: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  zip: 'application/zip',
  txt: 'text/plain',
  json: 'application/json',
  yml: 'text/yaml',
  yaml: 'text/yaml',
  toml: 'text/plain',
  properties: 'text/plain',
  md: 'text/markdown',
  log: 'text/plain',
  pdf: 'application/pdf',
}

export const ACCEPT_ATTRIBUTE = Object.keys(ALLOWED)
  .map((ext) => `.${ext}`)
  .join(',')

export function checkAttachment(file: File): { ok: true; mimeType: string } | { ok: false; error: string } {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  const mimeType = ALLOWED[ext]
  if (!mimeType) return { ok: false, error: `"${file.name}" is not an allowed file type` }
  if (file.size === 0) return { ok: false, error: `"${file.name}" is empty` }
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: `"${file.name}" is larger than 15 MB` }
  return { ok: true, mimeType }
}

export function safeFileName(name: string): string {
  return name.replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 150) || 'file'
}

export const TICKET_CATEGORIES = [
  'GENERAL',
  'WEBSITE',
  'STORE',
  'BILLING',
  'REVIEW',
  'ACCOUNT',
  'OTHER',
] as const
export type TicketCategory = (typeof TICKET_CATEGORIES)[number]

export const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  GENERAL: 'General',
  WEBSITE: 'Website build',
  STORE: 'Shop and payouts',
  BILLING: 'Billing and plans',
  REVIEW: 'Site review',
  ACCOUNT: 'Account',
  OTHER: 'Other',
}
