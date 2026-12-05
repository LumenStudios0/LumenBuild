import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getCreditSummary } from '@/lib/tokens'
import { CREDIT_PACKAGES } from '@/lib/credit-packages'

// TEST MODE: Stripe test-mode payment links, one per package. Swap for live links when billing is approved.
const CREDIT_PACKAGE_TEST_LINKS: Record<number, string> = {
  45: 'https://buy.stripe.com/test_aFafZicOCbP46RtcGG9R603',
  108: 'https://buy.stripe.com/test_4gM3cw9Cq9GW0t5gWW9R604',
  270: 'https://buy.stripe.com/test_dRm28s5mabP4ejV2229R605',
  745: 'https://buy.stripe.com/test_14AbJ24i66uK0t5bCC9R606',
  1800: 'https://buy.stripe.com/test_14A5kEeWKbP4cbNayy9R607',
  4500: 'https://buy.stripe.com/test_3cIfZi01Q4mCcbNfSS9R608',
}
import { BuyCreditsButton } from './buy-credits-button'
import { CustomCreditAmount } from './custom-credit-amount'

export default async function UsagePage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const [creditSummary, recentUsage] = await Promise.all([
    getCreditSummary(userId),
    db.aiUsageRecord.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { website: { select: { name: true } } },
    }),
  ])

  return (
    <div className="settings-page">
      <BackButton fallback="/dashboard" />
      <h1>Usage &amp; Credits</h1>

      <section className="settings-section">
        <h2>This period</h2>
        {creditSummary ? (
          <>
            <p>
              {creditSummary.creditsUsed.toLocaleString()} / {creditSummary.monthlyAllowance.toLocaleString()} AI credits used
            </p>
            <p className="settings-section-hint">
              Resets {new Date(creditSummary.periodEnd).toLocaleDateString()}. Real usage, settled from what the AI provider
              actually reported for each request - never an estimate. Every AI action costs at least 1 credit; stronger
              models (Claude Haiku, Claude Sonnet) burn credits faster than Gemini Flash 2.5 for the same request.
            </p>
          </>
        ) : (
          <p className="settings-section-hint">No credit balance found for this account.</p>
        )}
      </section>

      <section className="settings-section">
        <h2>Buy extra credits</h2>
        <p className="settings-section-hint">
          Need more than your plan includes this period? Top up separately - these stack on top of your plan&apos;s allowance.
        </p>
        <div className="credit-packages-grid">
          {CREDIT_PACKAGES.map((pkg) => (
            <div key={pkg.id} className="credit-package-card">
              <h3>{pkg.credits.toLocaleString()} credits</h3>
              <p className="credit-package-amount">${(pkg.priceCents / 100).toFixed(2)}</p>
              <BuyCreditsButton label="Buy" href={CREDIT_PACKAGE_TEST_LINKS[pkg.credits]} />
            </div>
          ))}
          <CustomCreditAmount />
        </div>
      </section>

      <section className="settings-section">
        <h2>Recent requests</h2>
        {recentUsage.length === 0 ? (
          <p className="settings-section-hint">No AI requests yet.</p>
        ) : (
          <table className="usage-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Website</th>
                <th>Type</th>
                <th>Model</th>
                <th>Credits</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentUsage.map((record) => (
                <tr key={record.id}>
                  <td>{new Date(record.createdAt).toLocaleString()}</td>
                  <td>{record.website?.name ?? '-'}</td>
                  <td>{record.kind}</td>
                  <td>{record.model}</td>
                  <td>{record.creditsCharged.toLocaleString()}</td>
                  <td className={record.succeeded ? 'usage-ok' : 'usage-failed'}>{record.succeeded ? 'OK' : 'Failed'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
