import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { websiteForServerToken } from '@/lib/server-token'

// The plugin polls this every few seconds. It gets the pending deliveries for its site, with {player}
// already replaced by the buyer's name. Each delivery is marked by the result endpoint.
export async function GET(request: NextRequest) {
  const website = await websiteForServerToken(request.headers.get('authorization'))
  if (!website) return NextResponse.json({ error: 'Invalid token' }, { status: 401 })

  const rows = await db.storeDelivery.findMany({
    where: { websiteId: website.id, status: 'PENDING', attempts: { lt: 5 } },
    orderBy: { createdAt: 'asc' },
    take: 20,
  })

  return NextResponse.json({
    deliveries: rows.map((row) => ({
      id: row.id,
      player: row.minecraftName,
      commands: (Array.isArray(row.commands) ? (row.commands as string[]) : []).map((cmd) =>
        cmd.split('{player}').join(row.minecraftName),
      ),
    })),
  })
}
