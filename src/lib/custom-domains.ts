import { randomBytes } from 'crypto'
import { resolveTxt } from 'dns/promises'

// Hostnames LumenBuild itself answers to - never allowed as a customer's custom domain.
const RESERVED_SUFFIXES = ['lumenbuild.net', 'lumenwebsite.com']

// One label of a hostname: letters, digits and hyphens, not starting or ending with a hyphen.
const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/

export function normalizeDomain(input: string): string {
  return input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '')
}

// A real, ownable hostname: at least two labels, no IP address, not one of our own domains.
export function isValidCustomDomain(domain: string): boolean {
  if (domain.length > 255) return false
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(domain)) return false // IPv4 literal
  if (RESERVED_SUFFIXES.some((suffix) => domain === suffix || domain.endsWith(`.${suffix}`))) return false
  const labels = domain.split('.')
  if (labels.length < 2) return false
  return labels.every((label) => LABEL.test(label))
}

export function newVerificationToken(): string {
  return randomBytes(16).toString('hex')
}

export function verificationRecordName(domain: string): string {
  return `_lumenbuild-verify.${domain}`
}

// True if the domain's TXT record at _lumenbuild-verify.<domain> contains this exact token.
// A DNS lookup failure (NXDOMAIN, no TXT record yet, propagation delay) is treated as "not verified
// yet", not an error - the owner just added the record and tries again.
export async function domainHasVerificationTxt(domain: string, token: string): Promise<boolean> {
  try {
    const records = await resolveTxt(verificationRecordName(domain))
    return records.some((chunks) => chunks.join('') === token)
  } catch {
    return false
  }
}
