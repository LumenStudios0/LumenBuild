'use client'

import { useRouter } from 'next/navigation'

// Goes back to the previous page when there is one, otherwise to a sensible fallback page.
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter()
  return (
    <button
      type="button"
      className="back-button"
      onClick={() => {
        if (typeof window !== 'undefined' && window.history.length > 1) router.back()
        else router.push(fallback)
      }}
    >
      ← Back
    </button>
  )
}
