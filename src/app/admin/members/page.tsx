import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { getStaffContext, hasPermission, STAFF_ROLE_LABELS, type StaffRoleKey } from '@/lib/staff'
import { MemberRoleSelect } from './member-role-select'

// Every staff position can see and search all accounts (members.view). Only owners and studio leads
// see the role controls (members.manage_staff).
export default async function MembersPage({ searchParams }: { searchParams: { q?: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const actor = await getStaffContext((session.user as { id: string }).id)
  if (!hasPermission(actor, 'members.view')) redirect('/dashboard')

  const q = (searchParams.q ?? '').trim().slice(0, 100)
  const members = await db.user.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            { id: q },
          ],
        }
      : undefined,
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      subscription: { include: { plan: true } },
      _count: { select: { websites: true } },
    },
  })

  const canManage = hasPermission(actor, 'members.manage_staff')

  return (
    <div className="settings-page admin-page">
      <BackButton fallback="/admin" />
      <h1>Members</h1>

      <section className="settings-section">
        <form method="GET" className="admin-members-search">
          <input name="q" defaultValue={q} placeholder="Search by name, email or user id" maxLength={100} />
          <button type="submit">Search</button>
        </form>
        <p className="settings-section-hint">
          Showing {members.length} {q ? 'matching' : 'most recent'} account{members.length === 1 ? '' : 's'}.
        </p>
      </section>

      <section className="settings-section">
        <div className="admin-members-table">
          <div className="admin-members-row admin-members-head">
            <span>Name</span>
            <span>Email</span>
            <span>Plan</span>
            <span>Sites</span>
            <span>Staff role</span>
            <span>Joined</span>
          </div>
          {members.map((m) => {
            const role = m.isAdmin ? ((m.staffRole ?? 'OWNER') as StaffRoleKey) : null
            return (
              <div key={m.id} className={`admin-members-row${m.disabled ? ' admin-members-disabled' : ''}`}>
                <span>
                  {m.name ?? '—'}
                  {m.disabled && <span className="store-editor-tag">Disabled</span>}
                  <small className="admin-members-id">{m.id}</small>
                </span>
                <span>{m.email ?? '—'}</span>
                <span>{m.subscription?.plan.name ?? 'Free'}</span>
                <span>{m._count.websites}</span>
                <span>
                  {canManage && m.id !== actor.userId ? (
                    <MemberRoleSelect userId={m.id} current={role} />
                  ) : role ? (
                    STAFF_ROLE_LABELS[role]
                  ) : (
                    '—'
                  )}
                </span>
                <span>{m.createdAt.toISOString().slice(0, 10)}</span>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
