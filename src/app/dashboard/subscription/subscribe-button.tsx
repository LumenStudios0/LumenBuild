'use client'

// TEST MODE: opens a Stripe test-mode payment link (no real charge). Replace the href with the
// live link (or a server-created Checkout Session) once live billing is approved.
export function SubscribeButton({ href, label = 'Subscribe now', className = 'settings-save-btn' }: { href: string; label?: string; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener" className={className}>
      {label}
    </a>
  )
}
