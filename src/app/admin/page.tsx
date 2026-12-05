import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { PlanEditor } from './plan-editor'
import { UserRow } from './user-row'

// Spec Step 27: "Use server-side role checks. Do not rely on hiding admin buttons in the
// frontend." src/middleware.ts already redirects non-admins away from /admin before this page's
// code even runs - this is a second, independent check directly against the database (never the
// JWT alone), so a stale token can't grant access this page would otherwise render.
export default async function AdminPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const user = await db.user.findUnique({ where: { id: userId }, select: { isAdmin: true } })
  if (!user?.isAdmin) redirect('/dashboard')

  const [users, plans, recentLogs, usageAggregate] = await Promise.all([
    db.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { subscription: { include: { plan: true } }, tokenBalance: true, _count: { select: { websites: true } } },
    }),
    db.subscriptionPlan.findMany({ orderBy: { priceCentsMonthly: 'asc' } }),
    db.systemLog.findMany({ orderBy: { createdAt: 'desc' }, take: 40 }),
    db.aiUsageRecord.aggregate({ _sum: { totalTokens: true, creditsCharged: true }, _count: { id: true } }),
  ])

  return (
    <div className="settings-page admin-page">
      <BackButton fallback="/dashboard" />
      <h1>Admin</h1>
      <p>
        <a href="/admin/members">Members and staff →</a> · <a href="/admin/reviews">Review queue →</a> · <a href="/admin/tickets">Tickets →</a> · <a href="/admin/trials">Trials and codes →</a>
      </p>

      <section className="settings-section">
        <h2>Overview</h2>
        <p>
          {users.length} users shown · {usageAggregate._count.id.toLocaleString()} total AI requests ·{' '}
          {(usageAggregate._sum.creditsCharged ?? 0).toLocaleString()} total credits used (
          {(usageAggregate._sum.totalTokens ?? 0).toLocaleString()} raw tokens)
        </p>
      </section>

      <section className="settings-section">
        <h2>Plans</h2>
        <p className="settings-section-hint">
          Edited here, not hardcoded - every page that shows limits/pricing reads from these rows (spec Step 19/20).
        </p>
        <div className="admin-plans-grid">
          {plans.map((plan) => (
            <PlanEditor
              key={plan.id}
              plan={{
                id: plan.id,
                name: plan.name,
                priceCentsMonthly: plan.priceCentsMonthly,
                monthlyCredits: plan.monthlyCredits,
                tokenRefillHours: plan.tokenRefillHours,
                allowedModels: Array.isArray(plan.allowedModels) ? (plan.allowedModels as string[]) : [],
                maxWebsites: plan.maxWebsites,
                customDomainAllowed: plan.customDomainAllowed,
                active: plan.active,
              }}
            />
          ))}
        </div>
      </section>

      <section className="settings-section">
        <h2>Users</h2>
        <table className="usage-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Plan</th>
              <th>Websites</th>
              <th>Credits used</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <UserRow
                key={u.id}
                user={{
                  id: u.id,
                  name: u.name,
                  email: u.email,
                  planName: u.subscription?.plan.name ?? '—',
                  websiteCount: u._count.websites,
                  tokensUsed: u.tokenBalance?.creditsUsed ?? 0,
                  disabled: u.disabled,
                  isAdmin: u.isAdmin,
                }}
              />
            ))}
          </tbody>
        </table>
      </section>

      <section className="settings-section">
        <h2>Recent system logs</h2>
        <table className="usage-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Category</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {recentLogs.map((log) => (
              <tr key={log.id}>
                <td>{new Date(log.createdAt).toLocaleString()}</td>
                <td>{log.category}</td>
                <td>{log.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
