import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { normalizeStoreTemplate } from '@/lib/store-templates'
import { getStripe } from '@/lib/billing'
import { StoreEditor } from './store-editor'
import { MoneyTabs } from '../money-tabs'

export default async function StoreEditorPage({
  params,
  searchParams,
}: {
  params: { id: string }
  searchParams: { payouts?: string }
}) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    include: {
      storeCategories: { orderBy: { sortOrder: 'asc' } },
      storePackages: {
        orderBy: { sortOrder: 'asc' },
        include: { _count: { select: { purchases: true } } },
      },
    },
  })
  if (!website) notFound()

  // Coming back from Stripe's onboarding: re-read the account so the status is current right away.
  let payoutsReady = website.stripePayoutsReady
  if (website.stripeAccountId && searchParams.payouts === 'returned') {
    const account = await getStripe().accounts.retrieve(website.stripeAccountId)
    payoutsReady = Boolean(account.charges_enabled && account.details_submitted)
    if (payoutsReady !== website.stripePayoutsReady) {
      await db.website.update({ where: { id: website.id }, data: { stripePayoutsReady: payoutsReady } })
    }
  }

  return (
    <div className="settings-page">
      <BackButton fallback="/dashboard" />
      <h1>Shop: {website.name}</h1>
      <MoneyTabs websiteId={website.id} active="shop" />
      <p className="settings-section-hint">
        Build your shop here. Drag packages to reorder them or move them between categories. Options appear under their main package.
      </p>
      <StoreEditor
        websiteId={website.id}
        subdomain={website.subdomain}
        payoutsReady={payoutsReady}
        hasStripeAccount={Boolean(website.stripeAccountId)}
        template={normalizeStoreTemplate(website.storeTemplate)}
        published={website.published}
        hasServerToken={Boolean(website.serverTokenHash)}
        categories={website.storeCategories.map((c) => ({ id: c.id, name: c.name, sortOrder: c.sortOrder, visible: c.visible }))}
        packages={website.storePackages.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description ?? '',
          priceCents: p.priceCents,
          compareAtCents: p.compareAtCents,
          badge: p.badge ?? '',
          imageUrl: p.imageUrl ?? '',
          featured: p.featured,
          visible: p.visible,
          categoryId: p.categoryId,
          parentId: p.parentId,
          sortOrder: p.sortOrder,
          globalLimit: p.globalLimit,
          soldCount: p._count.purchases,
          deliveryCommands: Array.isArray(p.deliveryCommands) ? (p.deliveryCommands as string[]) : [],
        }))}
      />
    </div>
  )
}
