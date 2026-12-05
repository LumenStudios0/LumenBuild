import { BackButton } from '@/components/back-button'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { NewTicketForm } from '@/app/support/new-ticket'

export default async function SupportPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect('/sign-in')
  const userId = (session.user as { id: string }).id

  const tickets = await db.supportTicket.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 100 })

  return (
    <div className="settings-page">
      <BackButton fallback="/dashboard" />
      <h1>Support</h1>
      <section className="settings-section">
        <h2>Open a ticket</h2>
        <NewTicketForm />
      </section>
      <section className="settings-section">
        <h2>Your tickets</h2>
        {tickets.length === 0 && <p className="settings-section-hint">No tickets yet.</p>}
        {tickets.map((t) => (
          <p key={t.id}>
            <Link href={`/dashboard/support/${t.id}`}>{t.subject}</Link>{' '}
            <span className="store-editor-tag">{t.status.replace('_', ' ').toLowerCase()}</span>
          </p>
        ))}
      </section>
    </div>
  )
}
