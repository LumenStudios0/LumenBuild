import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'
import { BackButton } from '@/components/back-button'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getWallet, type WalletPayout } from '@/lib/stripe-wallet'
import { ownerFeeBps } from '@/lib/store-fee-owner'
import { money, dayInZone, whenInZone } from '@/lib/money-format'
import { validTimeZone } from '@/lib/timezone'
import { MoneyTabs } from '../money-tabs'
import { TimezoneSync } from '../timezone-sync'
import { FeeCalculator } from './fee-calculator'

const PAYOUT_LABELS: Record<string, string> = {
  paid: 'Paid',
  pending: 'Scheduled',
  in_transit: 'On the way',
  failed: 'Failed',
  canceled: 'Canceled',
}

function payoutTone(status: string): string {
  if (status === 'paid') return 'money-pill-ok'
  if (status === 'pending' || status === 'in_transit') return 'money-pill-info'
  return 'money-pill-bad'
}

export default async function WalletPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    select: { id: true, name: true, stripeAccountId: true, stripePayoutsReady: true },
  })
  if (!website) notFound()

  const tz = validTimeZone(cookies().get('lb_tz')?.value)
  const wallet = await getWallet(website.stripeAccountId, website.stripePayoutsReady)
  const feeBps = await ownerFeeBps(userId)

  // Keep the stored "ready" flag in step with what Stripe says now.
  if (wallet.connected && wallet.ready !== website.stripePayoutsReady) {
    await db.website.update({ where: { id: website.id }, data: { stripePayoutsReady: wallet.ready } })
  }

  const heroTone = !wallet.connected ? 'todo' : wallet.ready ? 'ok' : 'warn'
  const heroTitle = !wallet.connected
    ? 'Connect payouts to get paid'
    : wallet.ready
      ? 'Payouts are on'
      : 'Stripe needs a few things before it can pay you'

  return (
    <div className="money-page">
      <TimezoneSync />
      <BackButton fallback="/dashboard" />
      <h1>Wallet: {website.name}</h1>
      <MoneyTabs websiteId={website.id} active="wallet" />
      <p className="money-sub">Your Stripe balance, payouts and bank account. Money moves between Stripe and your bank on Stripe&apos;s schedule.</p>

      <section className={`money-hero money-hero-${heroTone}`}>
        <div>
          <h2>{heroTitle}</h2>
          {!wallet.connected && <p>Stripe pays you directly for each sale. Setup takes a few minutes and Stripe handles identity and bank details on its own secure page.</p>}
          {wallet.connected && wallet.ready && <p>{wallet.schedule ?? 'Stripe pays out to your bank account automatically.'}</p>}
          {wallet.connected && !wallet.ready && wallet.needs.length > 0 && (
            <ul>
              {wallet.needs.map((need) => (
                <li key={need}>{need}</li>
              ))}
            </ul>
          )}
          {wallet.disabledReason && <p className="money-error">Stripe has paused payouts: {wallet.disabledReason}</p>}
        </div>
        <div className="money-hero-actions">
          {(!wallet.connected || !wallet.ready) && (
            <form method="POST" action={`/api/websites/${website.id}/store-payouts`}>
              <button type="submit" className="money-primary">
                {wallet.connected ? 'Finish payout setup' : 'Connect payouts with Stripe'}
              </button>
            </form>
          )}
          {wallet.connected && (
            <form method="POST" action={`/api/websites/${website.id}/stripe-dashboard`}>
              <button type="submit">Open my Stripe dashboard</button>
            </form>
          )}
        </div>
      </section>

      {wallet.errors.length > 0 && (
        <p className="money-warn">Some Stripe data could not be loaded right now, so parts of this page may be out of date: {wallet.errors.join('; ')}</p>
      )}

      <div className="money-periods">
        <div className="money-period">
          <span className="money-period-label">Available now</span>
          <strong className="money-period-net">{money(wallet.availableCents, wallet.currency)}</strong>
          <small>Ready to be paid out</small>
        </div>
        <div className="money-period">
          <span className="money-period-label">Settling</span>
          <strong className="money-period-net">{money(wallet.settlingCents, wallet.currency)}</strong>
          <small>Still clearing. Each sale becomes available on its date below.</small>
        </div>
        <div className="money-period">
          <span className="money-period-label">Paid out, last 30 days</span>
          <strong className="money-period-net">{money(wallet.paidOut30Cents, wallet.currency)}</strong>
          <small>Sent to your bank</small>
        </div>
        <div className="money-period">
          <span className="money-period-label">Next payout</span>
          {wallet.nextPayout ? (
            <>
              <strong className="money-period-net">{money(wallet.nextPayout.amountCents, wallet.nextPayout.currency)}</strong>
              <small>
                {PAYOUT_LABELS[wallet.nextPayout.status] ?? wallet.nextPayout.status}
                {wallet.nextPayout.arrivalDate ? ` · arrives ${dayInZone(wallet.nextPayout.arrivalDate, tz)}` : ''}
              </small>
            </>
          ) : (
            <>
              <strong className="money-period-net">None</strong>
              <small>Nothing is on the way right now</small>
            </>
          )}
        </div>
      </div>

      <section className="money-card">
        <h2>Where your money goes</h2>
        {wallet.bank ? (
          <p>
            <strong>{wallet.bank.bankName ?? 'Bank account'}</strong> ending in {wallet.bank.last4 ?? '••••'} · {wallet.bank.currency.toUpperCase()} ·{' '}
            <span className={wallet.bank.status === 'new' || wallet.bank.status === 'validated' ? 'money-pill money-pill-ok' : 'money-pill money-pill-info'}>
              {wallet.bank.status}
            </span>
          </p>
        ) : (
          <p className="money-muted">No bank account on file yet. Stripe asks for one during payout setup.</p>
        )}
        <p className="money-muted">
          Bank details stay with Stripe. LumenBuild never sees or stores them. To change your bank account, open your Stripe dashboard above.
        </p>
      </section>

      <section className="money-card">
        <h2>Settling</h2>
        {wallet.movements.filter((m) => m.settling).length === 0 ? (
          <p className="money-muted">Nothing is settling right now. Every sale is already available or paid out.</p>
        ) : (
          <div className="money-table-wrap">
            <table className="money-table">
              <thead>
                <tr>
                  <th>Sale date</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Fees</th>
                  <th>Net</th>
                  <th>Available on</th>
                </tr>
              </thead>
              <tbody>
                {wallet.movements
                  .filter((m) => m.settling)
                  .map((m) => (
                    <tr key={m.id}>
                      <td>{whenInZone(m.createdAt, tz)}</td>
                      <td>{m.label}</td>
                      <td>{money(m.grossCents, wallet.currency)}</td>
                      <td>{money(m.feeCents, wallet.currency)}</td>
                      <td>{money(m.netCents, wallet.currency)}</td>
                      <td>{dayInZone(m.availableOn, tz)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="money-card">
        <h2>Payouts</h2>
        {wallet.payouts.length === 0 ? (
          <p className="money-muted">No payouts yet.</p>
        ) : (
          <div className="money-table-wrap">
            <table className="money-table">
              <thead>
                <tr>
                  <th>Requested</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Arrives</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {wallet.payouts.map((p: WalletPayout) => (
                  <tr key={p.id}>
                    <td>{whenInZone(p.createdAt, tz)}</td>
                    <td>{money(p.amountCents, p.currency)}</td>
                    <td>
                      <span className={`money-pill ${payoutTone(p.status)}`}>{PAYOUT_LABELS[p.status] ?? p.status}</span>
                    </td>
                    <td>{p.arrivalDate ? dayInZone(p.arrivalDate, tz) : '—'}</td>
                    <td className="money-muted">{p.failure ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="money-card">
        <h2>Balance activity</h2>
        {wallet.movements.length === 0 ? (
          <p className="money-muted">No balance activity yet.</p>
        ) : (
          <div className="money-table-wrap">
            <table className="money-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Fees</th>
                  <th>Net</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {wallet.movements.map((m) => (
                  <tr key={m.id}>
                    <td>{whenInZone(m.createdAt, tz)}</td>
                    <td>{m.label}</td>
                    <td>{money(m.grossCents, wallet.currency)}</td>
                    <td>{money(m.feeCents, wallet.currency)}</td>
                    <td>{money(m.netCents, wallet.currency)}</td>
                    <td>{m.settling ? <span className="money-pill money-pill-info">Settling</span> : <span className="money-pill money-pill-ok">Available</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="money-card">
        <h2>What a sale pays you</h2>
        <p className="money-muted">Try a price to see what you keep from one sale.</p>
        <FeeCalculator feeBps={feeBps} />
      </section>
    </div>
  )
}
