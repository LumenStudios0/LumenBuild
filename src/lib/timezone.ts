// Calendar helpers for money pages. Revenue "today" and "this month" depend on the owner's own
// timezone, which the browser reports in a cookie (see timezone-sync.tsx). Node's Intl does the work.

export function validTimeZone(tz: string | null | undefined): string {
  if (!tz) return 'UTC'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return 'UTC'
  }
}

function partsIn(date: Date, tz: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const out: Record<string, number> = {}
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') out[part.type] = Number(part.value)
  }
  return { y: out.year, m: out.month, d: out.day, h: out.hour, mi: out.minute, s: out.second }
}

/** The calendar date (in the zone) that a moment falls on. */
export function calendarDate(date: Date, tz: string): { y: number; m: number; d: number } {
  const p = partsIn(date, tz)
  return { y: p.y, m: p.m, d: p.d }
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** YYYY-MM-DD for the calendar day a moment falls on, in the zone. */
export function dayKey(date: Date, tz: string): string {
  const { y, m, d } = calendarDate(date, tz)
  return `${y}-${pad2(m)}-${pad2(d)}`
}

/** The instant of local midnight on a calendar date in the zone. Month and day may overflow (day 0 = last day of the previous month). */
export function zonedMidnight(y: number, m: number, d: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d)
  const p = partsIn(new Date(guess), tz)
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s)
  return new Date(guess - (asUtc - guess))
}
