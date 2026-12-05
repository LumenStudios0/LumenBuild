import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getCreditSummary } from '@/lib/tokens'
import { AccountActions } from './account-actions'

export default async function AccountPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const [user, subscription, creditSummary, websiteCount] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, include: { accounts: { select: { provider: true } } } }),
    db.userSubscription.findUnique({ where: { userId }, include: { plan: true } }),
    getCreditSummary(userId),
    db.website.count({ where: { userId } }),
  ])
  if (!user) redirect('/sign-in')

  const connectedProviders = new Set(user.accounts.map((a) => a.provider))

  return (
    <div className="settings-page">
      <BackButton fallback="/dashboard" />
      <h1>Account Settings</h1>

      <section className="settings-section">
        <h2>Profile</h2>
        <div className="account-profile-row">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {user.image && <img src={user.image} alt="" className="account-avatar" />}
          <div>
            <p>{user.name ?? 'Unnamed'}</p>
            {user.email && <p className="settings-section-hint">{user.email}</p>}
          </div>
        </div>
      </section>

      <section className="settings-section">
        <h2>Connected accounts</h2>
        <p className="account-connection">
          Google {connectedProviders.has('google') ? '✓ Connected' : '— Not connected'}
        </p>
        <p className="account-connection">
          Discord {connectedProviders.has('discord') ? '✓ Connected' : '— Not connected'}
        </p>
      </section>

      <section className="settings-section">
        <h2>Subscription &amp; usage</h2>
        <p>{subscription?.plan.name ?? 'Free'} plan · {websiteCount} website{websiteCount === 1 ? '' : 's'}</p>
        {creditSummary && (
          <p className="settings-section-hint">
            {creditSummary.creditsRemaining.toLocaleString()} / {creditSummary.monthlyAllowance.toLocaleString()} AI credits remaining
          </p>
        )}
      </section>

      <AccountActions />
    </div>
  )
}
