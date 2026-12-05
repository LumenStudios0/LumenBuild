import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { SettingsForm } from './settings-form'

export default async function WebsiteSettingsPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const [website, subscription] = await Promise.all([
    db.website.findFirst({
      where: { id: params.id, userId },
      include: {
        serverInfo: true,
        storePackages: { orderBy: { sortOrder: 'asc' } },
        tebexIntegration: true,
        domains: true,
      },
    }),
    db.userSubscription.findUnique({ where: { userId }, select: { plan: { select: { customDomainAllowed: true } } } }),
  ])
  if (!website) notFound()
  const customDomain = website.domains[0]

  return (
    <SettingsForm
      websiteId={website.id}
      websiteName={website.name}
      customDomainAllowed={subscription?.plan.customDomainAllowed ?? false}
      customDomain={
        customDomain
          ? { domain: customDomain.domain, verified: customDomain.verified, verificationToken: customDomain.verificationToken }
          : null
      }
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
