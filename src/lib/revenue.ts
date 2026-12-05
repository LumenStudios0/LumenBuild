import { db } from '@/lib/db'
import { DEFAULT_STORE_FEE_BPS, platformFeeFor } from '@/lib/store-fees'
import { calendarDate, dayKey, zonedMidnight } from '@/lib/timezone'

const DAY_MS = 86_400_000

interface SaleFeeFields {
  amountCents: number
  platformFeeCents: number | null
  stripeFeeCents: number | null
}

// The fees taken off one sale. Sales from before fee tiers have no stored platform fee and were all charged
// the Free rate. Sales from before owners paid Stripe's fee have no Stripe fee, so the owner paid none.
export function saleFees(sale: SaleFeeFields): { platform: number; stripe: number; total: number } {
  const platform = sale.platformFeeCents ?? platformFeeFor(sale.amountCents, DEFAULT_STORE_FEE_BPS)
  const stripe = sale.stripeFeeCents ?? 0
  return { platform, stripe, total: platform + stripe }
}

// What the owner keeps from one sale.
export function saleNetCents(sale: SaleFeeFields): number {
  return sale.amountCents - saleFees(sale).total
}

interface Totals {
  gross: number
  fee: number
  sales: number
}

async function totals(websiteId: string, from: Date, to: Date): Promise<Totals> {
  const range = { websiteId, createdAt: { gte: from, lt: to } }
  const [r, legacy] = await Promise.all([
    db.storePurchase.aggregate({
      where: range,
      _sum: { amountCents: true, platformFeeCents: true, stripeFeeCents: true },
      _count: { _all: true },
    }),
    db.storePurchase.aggregate({
      where: { ...range, platformFeeCents: null },
      _sum: { amountCents: true },
    }),
  ])
  return {
    gross: r._sum.amountCents ?? 0,
    fee: (r._sum.platformFeeCents ?? 0) + (r._sum.stripeFeeCents ?? 0) + platformFeeFor(legacy._sum.amountCents ?? 0, DEFAULT_STORE_FEE_BPS),
    sales: r._count._all,
  }
}

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? null : 100
  return Math.round(((current - previous) / previous) * 100)
}

export interface RevenueSnapshot {
  periods: Array<{ key: string; label: string; grossCents: number; netCents: number; sales: number; deltaPct: number | null }>
  days: Array<{ key: string; label: string; grossCents: number; sales: number }>
  bestDay: { label: string; grossCents: number } | null
  averageOrderCents: number | null
  topAllTime: Array<{ id: string; name: string; parentName: string | null; imageUrl: string | null; grossCents: number; sales: number }>
  topLast30: Array<{ id: string; name: string; parentName: string | null; imageUrl: string | null; grossCents: number; sales: number }>
  recent: Array<{ id: string; name: string; parentName: string | null; grossCents: number; feeCents: number; createdAt: Date; buyer: string | null }>
  soldOut: Array<{ id: string; name: string }>
  almostSoldOut: Array<{ id: string; name: string; left: number }>
  goal: { goalCents: number | null; monthNetCents: number; paceNetCents: number; dayOfMonth: number; daysInMonth: number }
}

// Everything the revenue page shows. Money here is what buyers paid, less each sale's platform fee and estimated Stripe fee.
// Refunds are not subtracted here; the Wallet page shows what Stripe actually moved.
export async function getRevenue(websiteId: string, tz: string, goalCents: number | null, now = new Date()): Promise<RevenueSnapshot> {
  const { y, m, d } = calendarDate(now, tz)
  const today = zonedMidnight(y, m, d, tz)
  const yesterday = zonedMidnight(y, m, d - 1, tz)
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS)

  const windows = [
    { key: 'today', label: 'Today', cur: [today, now] as const, prev: [yesterday, today] as const },
    { key: 'week', label: 'Past 7 days', cur: [ago(7), now] as const, prev: [ago(14), ago(7)] as const },
    { key: 'month', label: 'Past 30 days', cur: [ago(30), now] as const, prev: [ago(60), ago(30)] as const },
    { key: 'year', label: 'Past year', cur: [ago(365), now] as const, prev: [ago(730), ago(365)] as const },
  ]
  const monthStart = zonedMidnight(y, m, 1, tz)
  const start30 = zonedMidnight(y, m, d - 29, tz)

  const [windowTotals, allTime, mtd, recentRows, topAllRows, top30Rows, sales, limited] = await Promise.all([
    Promise.all(windows.map(async (w) => ({ cur: await totals(websiteId, w.cur[0], w.cur[1]), prev: await totals(websiteId, w.prev[0], w.prev[1]) }))),
    totals(websiteId, new Date(0), now),
    totals(websiteId, monthStart, now),
    db.storePurchase.findMany({
      where: { websiteId, createdAt: { gte: start30 } },
      select: { createdAt: true, amountCents: true },
    }),
    db.storePurchase.groupBy({
      by: ['packageId'],
      where: { websiteId },
      _sum: { amountCents: true },
      _count: { _all: true },
      orderBy: { _sum: { amountCents: 'desc' } },
      take: 6,
    }),
    db.storePurchase.groupBy({
      by: ['packageId'],
      where: { websiteId, createdAt: { gte: ago(30) } },
      _sum: { amountCents: true },
      _count: { _all: true },
      orderBy: { _sum: { amountCents: 'desc' } },
      take: 6,
    }),
    db.storePurchase.findMany({
      where: { websiteId },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { id: true, amountCents: true, platformFeeCents: true, stripeFeeCents: true, createdAt: true, pkg: { select: { name: true, parent: { select: { name: true } } } } },
    }),
    db.storePackage.findMany({
      where: { websiteId, globalLimit: { not: null } },
      select: { id: true, name: true, globalLimit: true, _count: { select: { purchases: true } } },
    }),
  ])

  const periods: RevenueSnapshot['periods'] = windows.map((w, i) => ({
    key: w.key,
    label: w.label,
    grossCents: windowTotals[i].cur.gross,
    netCents: windowTotals[i].cur.gross - windowTotals[i].cur.fee,
    sales: windowTotals[i].cur.sales,
    deltaPct: percentChange(windowTotals[i].cur.gross, windowTotals[i].prev.gross),
  }))
  periods.push({
    key: 'all',
    label: 'All time',
    grossCents: allTime.gross,
    netCents: allTime.gross - allTime.fee,
    sales: allTime.sales,
    deltaPct: null,
  })

  // Last 30 calendar days, one bar each, in the owner's timezone.
  const byDay = new Map<string, { gross: number; sales: number }>()
  for (const row of recentRows) {
    const key = dayKey(row.createdAt, tz)
    const bucket = byDay.get(key) ?? { gross: 0, sales: 0 }
    bucket.gross += row.amountCents
    bucket.sales += 1
    byDay.set(key, bucket)
  }
  const days: RevenueSnapshot['days'] = []
  for (let i = 29; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1, d - i))
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
    const bucket = byDay.get(key) ?? { gross: 0, sales: 0 }
    days.push({
      key,
      label: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      grossCents: bucket.gross,
      sales: bucket.sales,
    })
  }
  const bestDayRow = days.reduce<(typeof days)[number] | null>((best, day) => (day.grossCents > 0 && (!best || day.grossCents > best.grossCents) ? day : best), null)
  const gross30 = days.reduce((sum, day) => sum + day.grossCents, 0)
  const sales30 = days.reduce((sum, day) => sum + day.sales, 0)

  // Best sellers: resolve package names in one query.
  const ids = [...new Set([...topAllRows, ...top30Rows].map((r) => r.packageId))]
  const packages: Array<{ id: string; name: string; imageUrl: string | null; parent: { name: string } | null }> = ids.length
    ? await db.storePackage.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true, imageUrl: true, parent: { select: { name: true } } },
      })
    : []
  const pkgById = new Map(packages.map((p) => [p.id, p]))
  const toTop = (rows: typeof topAllRows) =>
    rows.map((r) => {
      const pkg = pkgById.get(r.packageId)
      return {
        id: r.packageId,
        name: pkg?.name ?? 'Deleted package',
        parentName: pkg?.parent?.name ?? null,
        imageUrl: pkg?.imageUrl ?? null,
        grossCents: r._sum.amountCents ?? 0,
        sales: r._count._all,
      }
    })

  // Buyer names come from the delivery queue, which holds the Minecraft name for each purchase.
  const deliveries = sales.length
    ? await db.storeDelivery.findMany({
        where: { purchaseId: { in: sales.map((s) => s.id) } },
        select: { purchaseId: true, minecraftName: true },
      })
    : []
  const buyerByPurchase = new Map(deliveries.map((x) => [x.purchaseId, x.minecraftName]))

  const soldOut = limited
    .filter((p) => p.globalLimit !== null && p._count.purchases >= p.globalLimit)
    .map((p) => ({ id: p.id, name: p.name }))
  const almostSoldOut = limited
    .map((p) => ({ id: p.id, name: p.name, left: (p.globalLimit ?? 0) - p._count.purchases }))
    .filter((p) => p.left > 0 && p.left <= 5)

  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const monthNet = mtd.gross - mtd.fee

  return {
    periods,
    days,
    bestDay: bestDayRow ? { label: bestDayRow.label, grossCents: bestDayRow.grossCents } : null,
    averageOrderCents: sales30 > 0 ? Math.round(gross30 / sales30) : null,
    topAllTime: toTop(topAllRows),
    topLast30: toTop(top30Rows),
    recent: sales.map((s) => ({
      id: s.id,
      name: s.pkg.name,
      parentName: s.pkg.parent?.name ?? null,
      grossCents: s.amountCents,
      feeCents: saleFees(s).total,
      createdAt: s.createdAt,
      buyer: buyerByPurchase.get(s.id) ?? null,
    })),
    soldOut,
    almostSoldOut,
    goal: {
      goalCents,
      monthNetCents: monthNet,
      paceNetCents: d > 0 ? Math.round((monthNet / d) * daysInMonth) : 0,
      dayOfMonth: d,
      daysInMonth,
    },
  }
}
