import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission } from '@/lib/staff'
import { TrialsAdmin } from './trials-admin'

export default async function TrialsPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'trials.grant')) redirect('/admin')

  const [plans, codes] = await Promise.all([
    db.subscriptionPlan.findMany({ where: { active: true }, orderBy: { priceCentsMonthly: 'asc' }, select: { id: true, name: true, tier: true } }),
    db.trialCode.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { plan: { select: { name: true } } } }),
  ])

  return (
    <div className="settings-page admin-page">
      <BackButton fallback="/admin" />
      <h1>Trials and codes</h1>
      <TrialsAdmin
        plans={plans.filter((p) => p.tier !== 'FREE').map((p) => ({ id: p.id, name: p.name }))}
        codes={codes.map((c) => ({
          id: c.id,
          code: c.code,
          plan: c.plan.name,
          days: c.days,
          uses: c.uses,
          maxUses: c.maxUses,
          active: c.active,
          expiresAt: c.expiresAt?.toISOString() ?? null,
        }))}
      />
    </div>
  )
}
