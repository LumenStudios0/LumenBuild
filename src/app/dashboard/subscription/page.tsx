import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getTokenSummary } from '@/lib/tokens'
import { UpgradeButton } from './upgrade-button'

function describeRefillCadence(hours: number): string {
  if (hours % (24 * 30) === 0) return 'resets monthly'
  if (hours % 24 === 0) return `resets every ${hours / 24} days`
  return `resets every ${hours} hours`
}

// Spec Step 20. Plan limits/prices are read from SubscriptionPlan rows (admin-editable), never
// hardcoded here - this page just displays whatever the admin dashboard's plan editor currently
// has set.
export default async function SubscriptionPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const [subscription, plans, tokenSummary] = await Promise.all([
    db.userSubscription.findUnique({ where: { userId }, include: { plan: true } }),
    db.subscriptionPlan.findMany({ where: { active: true }, orderBy: { priceCentsMonthly: 'asc' } }),
    getTokenSummary(userId),
  ])

  return (
    <div className="settings-page">
      <h1>Subscription</h1>

      <section className="settings-section">
        <h2>Current plan: {subscription?.plan.name ?? 'Free'}</h2>
        <p className="settings-section-hint">
          Beta: upgrades do not charge real money yet. Billing (Stripe) will be enabled after beta - requesting an upgrade now
          records your interest so Lumen staff can apply it manually.
        </p>
        {tokenSummary && (
          <p>
            {tokenSummary.tokensRemaining.toLocaleString()} / {tokenSummary.monthlyAllowance.toLocaleString()} AI tokens remaining
            this period ({describeRefillCadence(tokenSummary.refillIntervalHours)}).
          </p>
        )}
      </section>

      <div className="subscription-plans">
        {plans.map((plan) => {
          const features = Array.isArray(plan.features) ? (plan.features as string[]) : []
          const isCurrent = subscription?.plan.id === plan.id
          return (
            <section key={plan.id} className={`settings-section subscription-plan-card${isCurrent ? ' subscription-plan-current' : ''}`}>
              <h2>
                {plan.name} {isCurrent && <span className="subscription-current-badge">Current</span>}
              </h2>
              <p className="subscription-price">
                {plan.priceCentsMonthly === 0 ? 'Free' : `$${(plan.priceCentsMonthly / 100).toFixed(2)}/mo`}
              </p>
              <ul className="subscription-feature-list">
                {features.length > 0 ? (
                  features.map((feature, i) => <li key={i}>{feature}</li>)
                ) : (
                  <>
                    <li>{plan.monthlyTokens.toLocaleString()} AI tokens / month</li>
                    <li>
                      {plan.maxWebsites} website{plan.maxWebsites === 1 ? '' : 's'}
                    </li>
                  </>
                )}
              </ul>
              {!isCurrent && <UpgradeButton planId={plan.id} planName={plan.name} />}
            </section>
          )
        })}
      </div>
    </div>
  )
}
