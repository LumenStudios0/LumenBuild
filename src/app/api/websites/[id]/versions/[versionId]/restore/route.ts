import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'

// Spec Step 25: "Restore a previous version... do not permanently overwrite the only copy of a
// website." Restoring just repoints currentVersionId at an existing, already-immutable version
// row - it never deletes or rewrites anything, so every version (including the one you're
// restoring away from) stays in history and restorable itself.
export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string; versionId: string } },
) {
  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({ where: { id: params.id, userId } })
  if (!website) return NextResponse.json({ error: 'Website not found' }, { status: 404 })

  const version = await db.websiteVersion.findFirst({ where: { id: params.versionId, websiteId: website.id } })
  if (!version) return NextResponse.json({ error: 'Version not found' }, { status: 404 })

  await db.website.update({ where: { id: website.id }, data: { currentVersionId: version.id, status: 'READY' } })
  await db.systemLog.create({
    data: { userId, category: 'WEBSITE_EDIT', message: `Restored website "${website.name}" to an earlier version` },
  })

  return NextResponse.json({ document: version.content })
}
