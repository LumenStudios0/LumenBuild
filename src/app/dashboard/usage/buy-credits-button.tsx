'use client'

// Beta: no real payment processor is wired up yet. Same honest placeholder as plan Subscribe
// buttons (see /dashboard/subscription/subscribe-button.tsx) - clicking tells you plainly this
// isn't live yet instead of pretending to charge a card.
export function BuyCreditsButton({ label, className = 'settings-save-btn' }: { label: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.alert('This feature is still being worked on, try again soon.')}>
      {label}
    </button>
  )
}
