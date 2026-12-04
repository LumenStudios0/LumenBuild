import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getTokenSummary } from '@/lib/tokens'
import { CreateWebsiteButton } from './create-website-button'
import { WebsiteCard } from './website-card'

export default async function DashboardPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const [websites, subscription, tokenSummary] = await Promise.all([
    db.website.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } }),
    db.userSubscription.findUnique({ where: { userId }, include: { plan: true } }),
    getTokenSummary(userId),
  ])

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div>
          <h1>My Websites</h1>
          <p className="dashboard-plan-line">
            {subscription?.plan.name ?? 'Free'} plan
            {tokenSummary && ` · ${tokenSummary.tokensRemaining.toLocaleString()} / ${tokenSummary.monthlyAllowance.toLocaleString()} AI tokens left this month`}
          </p>
        </div>
        <CreateWebsiteButton
          disabled={subscription ? websites.length >= subscription.plan.maxWebsites : false}
        />
      </header>

      {websites.length === 0 ? (
        <div className="dashboard-empty">
          <p>You haven&apos;t created a website yet.</p>
          <CreateWebsiteButton disabled={false} />
        </div>
      ) : (
        <div className="dashboard-grid">
          {websites.map((website) => (
            <WebsiteCard key={website.id} website={website} />
          ))}
        </div>
      )}
    </div>
  )
}
