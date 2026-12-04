'use client'

// Beta: real billing isn't wired up yet. Rather than pretending a click actually changes your
// plan, this is honest about it - same notice the credit-package buy buttons on the usage page
// use (see /dashboard/usage/buy-credits-button.tsx).
export function SubscribeButton({ label = 'Subscribe now', className = 'settings-save-btn' }: { label?: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.alert('This feature is still being worked on, try again soon.')}>
      {label}
    </button>
  )
}
