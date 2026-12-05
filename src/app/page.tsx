import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { LandingPage } from '@/components/landing-page'

// Signed-in owners go straight to their dashboard. Everyone else sees the public home page.
export default async function RootPage() {
  const session = await getServerSession(authOptions)
  if (session?.user) redirect('/dashboard')

  const plans = await db.subscriptionPlan.findMany({
    where: { active: true },
    orderBy: { priceCentsMonthly: 'asc' },
    select: { id: true, name: true, tier: true, priceCentsMonthly: true, monthlyCredits: true, maxWebsites: true },
  })

  return <LandingPage plans={plans} />
}
