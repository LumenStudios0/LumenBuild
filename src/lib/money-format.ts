// Formatting for money pages. Amounts come in as cents; dates are shown in the owner's timezone.
export function money(cents: number, currency = 'usd'): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100)
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`
  }
}

export function whenInZone(date: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz }).format(date)
}

export function dayInZone(date: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: tz }).format(date)
}
