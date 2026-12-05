import Link from 'next/link'

// Spec Step 4: a sidebar that "should remain consistent throughout the application". Shared by
// every /dashboard/* page via this layout rather than copy-pasted into each one.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dashboard-shell">
      <nav className="dashboard-sidebar">
        <div className="dashboard-sidebar-brand">Lumen Build</div>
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
        <Link href="/dashboard/help" className="dashboard-sidebar-link">
          Help &amp; Support
        </Link>
        <Link href="/dashboard/support" className="dashboard-sidebar-link">
          My Tickets
        </Link>
      </nav>
      <div className="dashboard-shell-content">{children}</div>
    </div>
  )
}
