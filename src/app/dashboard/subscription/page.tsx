import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getCreditSummary } from '@/lib/tokens'
import { parseAllowedModels } from '@/lib/ai/models'
import { SubscribeButton } from './subscribe-button'

// TEST MODE: Stripe test-mode payment links per plan. Swap for live links when billing is approved.
const SUBSCRIBE_TEST_LINKS: Record<string, string> = {
  PRO: 'https://buy.stripe.com/test_28E6oI5ma9GW8ZB5ee9R600',
  ULTIMATE: 'https://buy.stripe.com/test_9B614o5mabP40t56ii9R601',
  ULTRA: 'https://buy.stripe.com/test_aFa28s15Uf1ga3FgWW9R602',
}

function describeRefillCadence(hours: number): string {
  if (hours === 24) return 'resets daily'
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

  const [subscription, plans, creditSummary] = await Promise.all([
    db.userSubscription.findUnique({ where: { userId }, include: { plan: true } }),
    db.subscriptionPlan.findMany({ where: { active: true }, orderBy: { priceCentsMonthly: 'asc' } }),
    getCreditSummary(userId),
  ])

  return (
    <div className="settings-page">
      <h1>Subscription</h1>

      <section className="settings-section">
        <h2>Current plan: {subscription?.plan.name ?? 'Free'}</h2>
        <p className="settings-section-hint">
          Beta: upgrades do not charge real money yet. Billing will be enabled after beta.
        </p>
        {creditSummary && (
          <p>
            {creditSummary.creditsRemaining.toLocaleString()} / {creditSummary.monthlyAllowance.toLocaleString()} AI credits remaining
            this period ({describeRefillCadence(creditSummary.refillIntervalHours)}).
          </p>
        )}
      </section>

      <div className="subscription-plans">
        {plans.map((plan) => {
          const features = Array.isArray(plan.features) ? (plan.features as string[]) : []
          const isCurrent = subscription?.plan.id === plan.id
          const models = parseAllowedModels(plan.allowedModels)
          const featured = plan.tier === 'ULTRA'
          return (
            <section
              key={plan.id}
              className={`settings-section subscription-plan-card${isCurrent ? ' subscription-plan-current' : ''}${featured ? ' subscription-plan-featured' : ''}`}
            >
              {featured && <div className="subscription-plan-ribbon">Most powerful</div>}
              <h2>
                {plan.name} {isCurrent && <span className="subscription-current-badge">Current</span>}
              </h2>
              <p className="subscription-price">
                {plan.priceCentsMonthly === 0 ? 'Free' : `$${(plan.priceCentsMonthly / 100).toFixed(2)}/mo`}
              </p>
              <p className="subscription-plan-models">
                {plan.tier === 'ULTRA' ? (
                  'All models + Our most powerful model'
                ) : (
                  <>
                    {models.length > 1 ? 'AI models: ' : 'AI model: '}
                    {models.map((m) => m.label).join(models.length > 1 ? ' + ' : '')}
                  </>
                )}
                {models.length > 1 && <span className="subscription-plan-models-hint"> (switch any time)</span>}
              </p>
              <ul className="subscription-feature-list">
                {features.length > 0 ? (
                  features.map((feature, i) => <li key={i}>{feature}</li>)
                ) : (
                  <>
                    <li>{plan.monthlyCredits.toLocaleString()} AI credits / month</li>
                    <li>
                      {plan.maxWebsites} website{plan.maxWebsites === 1 ? '' : 's'}
                    </li>
                  </>
                )}
              </ul>
              {!isCurrent && <SubscribeButton href={SUBSCRIBE_TEST_LINKS[plan.tier] ?? '#'} label={`Subscribe to ${plan.name}`} />}
            </section>
          )
        })}
      </div>
    </div>
  )
}
