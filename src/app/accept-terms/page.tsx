import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { ACCEPTANCE_ITEMS, ACCEPTANCE_KEY_POINTS, LEGAL_VERSION } from '@/lib/legal'
import { TermsModal } from '@/components/terms-modal'

// Shown before an account can use the dashboard. Each box must be ticked; the server checks them all again.
export default async function AcceptTermsPage({ searchParams }: { searchParams: { error?: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const user = await db.user.findUnique({ where: { id: userId }, select: { legalVersion: true } })
  if (user?.legalVersion === LEGAL_VERSION) redirect('/dashboard')

  return <TermsModal items={ACCEPTANCE_ITEMS} keyPoints={ACCEPTANCE_KEY_POINTS} showError={!!searchParams.error} />
}
