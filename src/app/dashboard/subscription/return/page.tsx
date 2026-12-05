import Link from 'next/link'
import { getStripe } from '@/lib/billing'

// Stripe sends the customer here after checkout. The plan itself is updated by the webhook, so
// this page only reports what Stripe says happened.
export default async function CheckoutReturnPage({ searchParams }: { searchParams: { session_id?: string } }) {
  const sessionId = searchParams.session_id
  let status: string | null = null
  if (sessionId) {
    try {
      const checkout = await getStripe().checkout.sessions.retrieve(sessionId)
      status = checkout.status
    } catch {
      status = null
    }
  }

  const complete = status === 'complete'

  return (
    <div className="settings-page">
      <h1>{complete ? 'Thanks for subscribing' : 'Checkout'}</h1>
      <section className="settings-section">
        {complete ? (
          <p>Your plan will update in a moment. You can check it on the subscription page.</p>
        ) : (
          <p>We could not confirm this checkout. If you were charged, check your plan on the subscription page.</p>
        )}
        <p>
          <Link href="/dashboard/subscription">Back to subscription</Link>
        </p>
      </section>
    </div>
  )
}
