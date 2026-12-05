import Link from 'next/link'

// The three money-related pages share this bar: Shop (the editor), Revenue and Wallet.
export function MoneyTabs({ websiteId, active }: { websiteId: string; active: 'shop' | 'revenue' | 'wallet' }) {
  const tabs = [
    { key: 'shop', label: 'Shop', href: `/dashboard/${websiteId}/store` },
    { key: 'revenue', label: 'Revenue', href: `/dashboard/${websiteId}/revenue` },
    { key: 'wallet', label: 'Wallet', href: `/dashboard/${websiteId}/wallet` },
  ] as const
  return (
    <nav className="money-tabs" aria-label="Shop sections">
      {tabs.map((tab) => (
        <Link key={tab.key} href={tab.href} className={tab.key === active ? 'money-tab money-tab-active' : 'money-tab'} aria-current={tab.key === active ? 'page' : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  )
}
