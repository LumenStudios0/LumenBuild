import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getTokenSummary } from '@/lib/tokens'

export default async function UsagePage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const [tokenSummary, recentUsage] = await Promise.all([
    getTokenSummary(userId),
    db.aiUsageRecord.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { website: { select: { name: true } } },
    }),
  ])

  return (
    <div className="settings-page">
      <h1>Usage &amp; Credits</h1>

      <section className="settings-section">
        <h2>This period</h2>
        {tokenSummary ? (
          <>
            <p>
              {tokenSummary.tokensUsed.toLocaleString()} / {tokenSummary.monthlyAllowance.toLocaleString()} AI tokens used
            </p>
            <p className="settings-section-hint">
              Resets {new Date(tokenSummary.periodEnd).toLocaleDateString()}. Real usage, settled from what the AI provider
              actually reported for each request - never an estimate.
            </p>
          </>
        ) : (
          <p className="settings-section-hint">No token balance found for this account.</p>
        )}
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
                <th>Tokens</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentUsage.map((record) => (
                <tr key={record.id}>
                  <td>{new Date(record.createdAt).toLocaleString()}</td>
                  <td>{record.website?.name ?? '-'}</td>
                  <td>{record.kind}</td>
                  <td>{record.totalTokens.toLocaleString()}</td>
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
