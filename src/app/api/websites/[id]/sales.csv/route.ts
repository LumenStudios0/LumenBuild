import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { saleFees, saleNetCents } from '@/lib/revenue'

// Spreadsheet programs run a cell that starts with = + - @ as a formula. Prefix those so a crafted
// product or player name cannot run one when the owner opens the file.
function csvCell(value: string | number | null): string {
  if (value === null) return ''
  let text = String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const money = (cents: number) => (cents / 100).toFixed(2)

// Owner-only. Every sale, newest first, as a CSV the owner can open in a spreadsheet.
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return new NextResponse('Not signed in', { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId }, select: { id: true, subdomain: true } })
  if (!website) return new NextResponse('Not found', { status: 404 })

  const sales = await db.storePurchase.findMany({
    where: { websiteId: website.id },
    orderBy: { createdAt: 'desc' },
    take: 10_000,
    select: { id: true, amountCents: true, platformFeeCents: true, stripeFeeCents: true, createdAt: true, pkg: { select: { name: true, parent: { select: { name: true } } } } },
  })
  const deliveries = sales.length
    ? await db.storeDelivery.findMany({
        where: { purchaseId: { in: sales.map((s) => s.id) } },
        select: { purchaseId: true, minecraftName: true },
      })
    : []
  const buyer = new Map(deliveries.map((d) => [d.purchaseId, d.minecraftName]))

  const header = ['Date (UTC)', 'Product', 'Option of', 'Price (USD)', 'Platform fee (USD)', 'Stripe fee, estimated (USD)', 'You receive (USD)', 'Minecraft name']
  const lines = [header.map(csvCell).join(',')]
  for (const sale of sales) {
    lines.push(
      [
        sale.createdAt.toISOString(),
        sale.pkg.name,
        sale.pkg.parent?.name ?? '',
        money(sale.amountCents),
        money(saleFees(sale).platform),
        money(saleFees(sale).stripe),
        money(saleNetCents(sale)),
        buyer.get(sale.id) ?? '',
      ]
        .map(csvCell)
        .join(','),
    )
  }

  const date = new Date().toISOString().slice(0, 10)
  return new NextResponse(lines.join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${website.subdomain}-sales-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
