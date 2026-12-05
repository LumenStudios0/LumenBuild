import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { BackButton } from '@/components/back-button'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getRevenue } from '@/lib/revenue'
import { money, whenInZone } from '@/lib/money-format'
import { validTimeZone } from '@/lib/timezone'
import { MoneyTabs } from '../money-tabs'
import { TimezoneSync } from '../timezone-sync'
import { RevenueGoalForm } from './revenue-goal-form'

export default async function RevenuePage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const website = await db.website.findFirst({
    where: { id: params.id, userId },
    select: { id: true, name: true, revenueGoalCents: true },
  })
  if (!website) notFound()

  const tz = validTimeZone(cookies().get('lb_tz')?.value)
  const data = await getRevenue(website.id, tz, website.revenueGoalCents)
  const maxDay = Math.max(1, ...data.days.map((d) => d.grossCents))
  const maxTop = Math.max(1, ...data.topAllTime.map((t) => t.grossCents))
  const maxTop30 = Math.max(1, ...data.topLast30.map((t) => t.grossCents))
  const goal = data.goal
  const goalProgress = goal.goalCents ? Math.min(100, Math.round((goal.monthNetCents / goal.goalCents) * 100)) : 0

  return (
    <div className="money-page">
      <TimezoneSync />
      <BackButton fallback="/dashboard" />
      <h1>Revenue: {website.name}</h1>
      <MoneyTabs websiteId={website.id} active="revenue" />
      <p className="money-sub">
        What buyers paid, after LumenBuild&apos;s platform fee and Stripe&apos;s estimated card fee on each sale. Refunds are not taken off here. The Wallet tab shows what Stripe actually moved.
      </p>

      <section className="money-card money-goal-card">
        <div className="money-goal-text">
          <h2>Monthly goal</h2>
          {goal.goalCents ? (
            <>
              <div className="money-progress" aria-hidden>
                <span style={{ width: `${goalProgress}%` }} />
              </div>
              <p>
                <strong>{money(goal.monthNetCents)}</strong> of {money(goal.goalCents)} this month ({goalProgress}%)
              </p>
              <p className="money-muted">
                Day {goal.dayOfMonth} of {goal.daysInMonth}. At this pace you finish the month at about <strong>{money(goal.paceNetCents)}</strong>.
              </p>
            </>
          ) : (
            <p className="money-muted">Set a monthly goal to see your progress and pace here.</p>
          )}
        </div>
        <RevenueGoalForm websiteId={website.id} currentCents={goal.goalCents} />
      </section>

      <div className="money-periods">
        {data.periods.map((p) => (
          <div key={p.key} className="money-period">
            <span className="money-period-label">{p.label}</span>
            <strong className="money-period-net">{money(p.netCents)}</strong>
            <small>
              {p.sales} sale{p.sales === 1 ? '' : 's'} · {money(p.grossCents)} paid
            </small>
            {p.deltaPct !== null && (
              <span className={p.deltaPct >= 0 ? 'money-delta money-up' : 'money-delta money-down'}>
                {p.deltaPct >= 0 ? '▲' : '▼'} {Math.abs(p.deltaPct)}% vs {p.key === 'today' ? 'yesterday' : 'the period before'}
              </span>
            )}
          </div>
        ))}
      </div>

      <section className="money-card">
        <div className="money-card-head">
          <h2>Last 30 days</h2>
          <span className="money-muted">
            {data.bestDay ? `Best day: ${data.bestDay.label} (${money(data.bestDay.grossCents)} paid)` : 'No sales in the last 30 days yet'}
            {data.averageOrderCents ? ` · Average order ${money(data.averageOrderCents)}` : ''}
          </span>
        </div>
        <div className="money-bars" role="img" aria-label="Daily amount paid over the last 30 days">
          {data.days.map((day, i) => (
            <div key={day.key} className="money-bar-col" title={`${day.label}: ${money(day.grossCents)} from ${day.sales} sale${day.sales === 1 ? '' : 's'}`}>
              <div
                className={day.grossCents > 0 ? 'money-bar' : 'money-bar money-bar-empty'}
                style={{ height: `${day.grossCents > 0 ? Math.max(3, Math.round((day.grossCents / maxDay) * 100)) : 1}%` }}
              />
              <span className="money-bar-day">{i % 5 === 0 ? day.label : ''}</span>
            </div>
          ))}
        </div>
      </section>

      {(data.soldOut.length > 0 || data.almostSoldOut.length > 0) && (
        <section className="money-alerts">
          {data.soldOut.map((p) => (
            <p key={p.id} className="money-alert money-alert-bad">
              <strong>{p.name}</strong> is sold out. Raise the sales limit in the shop editor to sell more.
            </p>
          ))}
          {data.almostSoldOut.map((p) => (
            <p key={p.id} className="money-alert">
              <strong>{p.name}</strong> has {p.left} left before it sells out.
            </p>
          ))}
        </section>
      )}

      <div className="money-two">
        <section className="money-card">
          <h2>Best sellers (all time)</h2>
          {data.topAllTime.length === 0 ? (
            <p className="money-muted">Nothing sold yet.</p>
          ) : (
            <ol className="money-top">
              {data.topAllTime.map((p) => (
                <li key={p.id}>
                  <div className="money-top-name">
                    <strong>{p.name}</strong>
                    {p.parentName && <small>option of {p.parentName}</small>}
                    <small>
                      {p.sales} sale{p.sales === 1 ? '' : 's'} · {money(p.grossCents)} paid
                    </small>
                  </div>
                  <span className="money-share" aria-hidden>
                    <span style={{ width: `${Math.round((p.grossCents / maxTop) * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="money-card">
          <h2>Best sellers (last 30 days)</h2>
          {data.topLast30.length === 0 ? (
            <p className="money-muted">No sales in the last 30 days.</p>
          ) : (
            <ol className="money-top">
              {data.topLast30.map((p) => (
                <li key={p.id}>
                  <div className="money-top-name">
                    <strong>{p.name}</strong>
                    {p.parentName && <small>option of {p.parentName}</small>}
                    <small>
                      {p.sales} sale{p.sales === 1 ? '' : 's'} · {money(p.grossCents)} paid
                    </small>
                  </div>
                  <span className="money-share" aria-hidden>
                    <span style={{ width: `${Math.round((p.grossCents / maxTop30) * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="money-card">
        <div className="money-card-head">
          <h2>Recent sales</h2>
          <a className="money-button" href={`/api/websites/${website.id}/sales.csv`}>
            Download all sales (CSV)
          </a>
        </div>
        {data.recent.length === 0 ? (
          <p className="money-muted">
            No sales yet. Once buyers check out, they show up here. <Link href={`/dashboard/${website.id}/store`}>Open the shop</Link>
          </p>
        ) : (
          <div className="money-table-wrap">
            <table className="money-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Product</th>
                  <th>Buyer</th>
                  <th>Paid</th>
                  <th>You receive</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((s) => (
                  <tr key={s.id}>
                    <td>{whenInZone(s.createdAt, tz)}</td>
                    <td>
                      {s.name}
                      {s.parentName && <small className="money-muted"> ({s.parentName})</small>}
                    </td>
                    <td>{s.buyer ?? <span className="money-muted">not recorded</span>}</td>
                    <td>{money(s.grossCents)}</td>
                    <td>{money(s.grossCents - s.feeCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
