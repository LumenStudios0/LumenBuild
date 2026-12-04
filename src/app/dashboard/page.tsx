import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getCreditSummary } from '@/lib/tokens'
import { CreateWebsiteButton } from './create-website-button'
import { WebsiteCard } from './website-card'

export default async function DashboardPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const [websites, subscription, creditSummary] = await Promise.all([
    db.website.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' } }),
    db.userSubscription.findUnique({ where: { userId }, include: { plan: true } }),
    getCreditSummary(userId),
  ])

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div>
          <h1>My Websites</h1>
          <p className="dashboard-plan-line">
            {subscription?.plan.name ?? 'Free'} plan
            {creditSummary && ` · ${creditSummary.creditsRemaining.toLocaleString()} / ${creditSummary.monthlyAllowance.toLocaleString()} AI credits left this period`}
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
