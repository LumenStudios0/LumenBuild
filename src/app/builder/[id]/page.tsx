import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getCreditSummary } from '@/lib/tokens'
import { AI_MODELS, MODEL_ORDER, parseAllowedModels } from '@/lib/ai/models'
import { LEGAL_VERSION } from '@/lib/legal'
import { BuilderWorkspace } from './builder-workspace'
import type { WebsiteDocument } from '@/lib/site-renderer'

export default async function BuilderPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const accepted = await db.user.findUnique({ where: { id: userId }, select: { legalVersion: true } })
  if (accepted?.legalVersion !== LEGAL_VERSION) redirect('/accept-terms')

  // Same ownership check as the generate API route: a user can only ever open their own
  // project by its URL (spec Step 2: "Users must not be able to access another user's account
  // or projects by changing a URL").
  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    include: {
      currentVersion: true,
      serverInfo: true,
      storePackages: { orderBy: { sortOrder: 'asc' } },
      tebexIntegration: true,
    },
  })
  if (!website) notFound()

  const [creditSummary, subscription] = await Promise.all([
    getCreditSummary(userId),
    db.userSubscription.findUnique({ where: { userId }, include: { plan: true } }),
  ])
  const unlocked = new Set(parseAllowedModels(subscription?.plan.allowedModels).map((m) => m.key))
  const allowedModels = MODEL_ORDER.map((key) => AI_MODELS[key]).map((m) => ({
    key: m.key,
    label: m.label,
    disabled: Boolean(m.comingSoon) || !unlocked.has(m.key),
    comingSoon: Boolean(m.comingSoon),
  }))

  return (
    <BuilderWorkspace
      website={{
        id: website.id,
        name: website.name,
        status: website.status,
        published: website.published,
        subdomain: website.subdomain,
      }}
      initialDocument={(website.currentVersion?.content as WebsiteDocument | undefined) ?? null}
      serverInfo={
        website.serverInfo
          ? {
              serverName: website.serverInfo.serverName,
              javaIp: website.serverInfo.javaIp,
              bedrockIp: website.serverInfo.bedrockIp,
              version: website.serverInfo.version,
              discordInvite: website.serverInfo.discordInvite,
              votingLinks: (website.serverInfo.votingLinks as Array<{ siteName: string; url: string }> | null) ?? null,
              staff: (website.serverInfo.staff as Array<{ name: string; role: string; imageUrl?: string }> | null) ?? null,
            }
          : null
      }
      storePackages={website.storePackages.map((pkg) => ({
        id: pkg.id,
        name: pkg.name,
        description: pkg.description,
        priceCents: pkg.priceCents,
        imageUrl: pkg.imageUrl,
        featured: pkg.featured,
        tebexPackageId: pkg.tebexPackageId,
      }))}
      tebexStoreUrl={website.tebexIntegration?.storeUrl ?? null}
      creditSummary={creditSummary}
      allowedModels={allowedModels}
    />
  )
}
