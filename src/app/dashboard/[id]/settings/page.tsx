import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { SettingsForm } from './settings-form'

export default async function WebsiteSettingsPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    include: {
      serverInfo: true,
      storePackages: { orderBy: { sortOrder: 'asc' } },
      tebexIntegration: true,
    },
  })
  if (!website) notFound()

  return (
    <SettingsForm
      websiteId={website.id}
      websiteName={website.name}
      serverInfo={
        website.serverInfo
          ? {
              serverName: website.serverInfo.serverName ?? '',
              javaIp: website.serverInfo.javaIp ?? '',
              bedrockIp: website.serverInfo.bedrockIp ?? '',
              port: website.serverInfo.port,
              version: website.serverInfo.version ?? '',
              serverType: website.serverInfo.serverType ?? '',
              description: website.serverInfo.description ?? '',
              discordInvite: website.serverInfo.discordInvite ?? '',
              votingLinks: (website.serverInfo.votingLinks as Array<{ siteName: string; url: string }> | null) ?? [],
              staff: (website.serverInfo.staff as Array<{ name: string; role: string; imageUrl?: string }> | null) ?? [],
            }
          : null
      }
      tebexStoreUrl={website.tebexIntegration?.storeUrl ?? ''}
      storePackages={website.storePackages.map((pkg) => ({
        id: pkg.id,
        name: pkg.name,
        description: pkg.description ?? '',
        priceCents: pkg.priceCents,
        category: pkg.category ?? '',
        featured: pkg.featured,
      }))}
    />
  )
}
