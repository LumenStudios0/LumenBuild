import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { ACCEPTANCE_ITEMS, LEGAL_VERSION } from '@/lib/legal'

// Shown before an account can use the dashboard. Each box must be ticked; the server checks them all again.
export default async function AcceptTermsPage({ searchParams }: { searchParams: { error?: string } }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const user = await db.user.findUnique({ where: { id: userId }, select: { legalVersion: true } })
  if (user?.legalVersion === LEGAL_VERSION) redirect('/dashboard')

  return (
    <main className="legal-page">
      <h1>Before you continue</h1>
      <p className="legal-summary">
        Please read and accept the following. You need to accept them once for each new version of these documents.
      </p>
      {searchParams.error && <p className="legal-error">Tick every box to continue.</p>}
      <form method="post" action="/api/legal/accept" className="legal-accept-form">
        {ACCEPTANCE_ITEMS.map((item) => (
          <label key={item.name} className="legal-check">
            <input type="checkbox" name={item.name} value="yes" required />
            <span>
              {item.text}
              {'link' in item && (
                <>
                  {' '}
                  <Link href={item.link} target="_blank">
                    Read it
                  </Link>
                </>
              )}
            </span>
          </label>
        ))}
        <button type="submit" className="legal-accept-button">
          I agree and continue
        </button>
      </form>
    </main>
  )
}
