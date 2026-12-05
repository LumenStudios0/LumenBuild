import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { BrandLogo } from '@/components/brand-logo'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { LEGAL_VERSION } from '@/lib/legal'

// Spec Step 4: a sidebar that "should remain consistent throughout the application". Shared by
// every /dashboard/* page via this layout rather than copy-pasted into each one.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Nobody uses the dashboard until they accept the current legal version.
  const session = await getServerSession(authOptions)
  let isAdmin = false
  if (session?.user) {
    const userId = (session.user as { id: string }).id
    const user = await db.user.findUnique({ where: { id: userId }, select: { legalVersion: true, isAdmin: true } })
    if (user?.legalVersion !== LEGAL_VERSION) redirect('/accept-terms')
    isAdmin = user?.isAdmin ?? false
  }

  return (
    <div className="dashboard-shell">
      <nav className="dashboard-sidebar">
        <div className="dashboard-sidebar-brand">
          <BrandLogo size={28} /> Lumen Build
        </div>
        <Link href="/dashboard" className="dashboard-sidebar-link">
          Dashboard
        </Link>
        <Link href="/dashboard" className="dashboard-sidebar-link">
          My Websites
        </Link>
        <span className="dashboard-sidebar-link dashboard-sidebar-link-disabled" title="Not built yet">
          Templates
        </span>
        <Link href="/dashboard/usage" className="dashboard-sidebar-link">
          Usage &amp; Credits
        </Link>
        <Link href="/dashboard/subscription" className="dashboard-sidebar-link">
          Subscription
        </Link>
        <Link href="/account" className="dashboard-sidebar-link">
          Account Settings
        </Link>
        <Link href="/dashboard/support" className="dashboard-sidebar-link">
          My Tickets
        </Link>
        {isAdmin && (
          <Link href="/admin" className="dashboard-sidebar-link dashboard-sidebar-link-admin">
            Admin Panel
          </Link>
        )}
      </nav>
      <div className="dashboard-shell-content">{children}</div>
    </div>
  )
}
