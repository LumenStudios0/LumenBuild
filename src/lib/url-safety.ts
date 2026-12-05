// Store images and similar links must be https:// with no embedded login. Anything else is dropped.
export function isSafeHttpsUrl(value: string | null | undefined): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 500
  } catch {
    return false
  }
}
