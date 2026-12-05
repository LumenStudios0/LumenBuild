import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getCreditSummary } from '@/lib/tokens'
import { parseAllowedModels } from '@/lib/ai/models'
import { CheckoutPanel } from './checkout-panel'
import { PRICE_INFO, SUBSCRIPTION_PRICE_IDS } from '@/lib/billing'
import { expireTrialIfNeeded } from '@/lib/trials'
import { feeBpsForTier, feePercentLabel } from '@/lib/store-fees'
import { RedeemCode } from './redeem-code'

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

  await expireTrialIfNeeded(userId)

  const [subscription, plans, creditSummary] = await Promise.all([
    db.userSubscription.findUnique({ where: { userId }, include: { plan: true } }),
    db.subscriptionPlan.findMany({ where: { active: true }, orderBy: { priceCentsMonthly: 'asc' } }),
    getCreditSummary(userId),
  ])

  const creditPercent =
    creditSummary && creditSummary.monthlyAllowance > 0
      ? Math.round((creditSummary.creditsRemaining / creditSummary.monthlyAllowance) * 100)
      : 0

  return (
    <div className="settings-page subscription-page">
      <header className="subscription-hero">
        <p className="subscription-eyebrow">Plans</p>
        <BackButton fallback="/dashboard" />
        <h1>Choose the plan that fits your build</h1>
        <p className="subscription-hero-sub">
          Upgrade or switch at any time. Every paid plan unlocks more AI power, more websites and premium themes.
        </p>
      </header>

      <section className="subscription-current">
        <div className="subscription-current-main">
          <p className="subscription-current-label">Your current plan</p>
          <h2>{subscription?.plan.name ?? 'Free'}</h2>
          <p className="subscription-current-note">
            Beta: upgrades do not charge real money yet. Billing will be enabled after beta.
          </p>
        </div>
        {creditSummary && (
          <div className="subscription-current-credits">
            <div className="subscription-credits-row">
              <span>
                <strong>{creditSummary.creditsRemaining.toLocaleString()}</strong> /{' '}
                {creditSummary.monthlyAllowance.toLocaleString()} AI credits
              </span>
              <span className="subscription-credits-refill">{describeRefillCadence(creditSummary.refillIntervalHours)}</span>
            </div>
            <div className="subscription-credits-bar" aria-hidden="true">
              <div className="subscription-credits-fill" style={{ width: `${creditPercent}%` }} />
            </div>
          </div>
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
              className={`subscription-plan-card${isCurrent ? ' subscription-plan-current' : ''}${featured ? ' subscription-plan-featured' : ''}`}
            >
              <div className="subscription-plan-top">
                {featured && <span className="subscription-plan-pill">Most powerful</span>}
                {isCurrent && <span className="subscription-current-badge">Current plan</span>}
              </div>
              <h2 className="subscription-plan-name">{plan.name}</h2>
              <p className="subscription-price">
                {plan.priceCentsMonthly === 0 ? (
                  'Free'
                ) : (
                  <>
                    <span className="subscription-price-amount">${(plan.priceCentsMonthly / 100).toFixed(2)}</span>
                    <span className="subscription-price-period">/ month</span>
                  </>
                )}
              </p>
              <p className="subscription-plan-models">
                {plan.tier === 'ULTRA' ? (
                  'All models + Claude Opus 5.5'
                ) : (
                  <>
                    {models.length > 1 ? 'AI models: ' : 'AI model: '}
                    {models.map((m) => m.label).join(models.length > 1 ? ' + ' : '')}
                  </>
                )}
                {models.length > 1 && <span className="subscription-plan-models-hint"> (switch any time)</span>}
              </p>
              <p className="subscription-plan-fee">
                Store sales: {feePercentLabel(feeBpsForTier(plan.tier))} LumenBuild fee per sale, plus Stripe&apos;s card fee.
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
              {!isCurrent && SUBSCRIPTION_PRICE_IDS[plan.tier] && (
                <CheckoutPanel
                  planName={plan.name}
                  options={[
                    {
                      priceId: SUBSCRIPTION_PRICE_IDS[plan.tier].monthly,
                      label: `Monthly - $${(PRICE_INFO[SUBSCRIPTION_PRICE_IDS[plan.tier].monthly].amountCents / 100).toFixed(2)}/mo`,
                    },
                    ...(SUBSCRIPTION_PRICE_IDS[plan.tier].quarterly
                      ? [
                          {
                            priceId: SUBSCRIPTION_PRICE_IDS[plan.tier].quarterly!,
                            label: `Quarterly - $${(PRICE_INFO[SUBSCRIPTION_PRICE_IDS[plan.tier].quarterly!].amountCents / 100).toFixed(2)} / 3 months (5% off)`,
                          },
                        ]
                      : []),
                  ]}
                />
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
