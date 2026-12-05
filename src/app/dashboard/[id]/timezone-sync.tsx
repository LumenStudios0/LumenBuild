'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// Tells the server the owner's timezone (once, as a cookie) so "today" and "this month" match their day.
export function TimezoneSync() {
  const router = useRouter()
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    const saved = document.cookie
      .split('; ')
      .find((c) => c.startsWith('lb_tz='))
      ?.split('=')[1]
    if (tz && decodeURIComponent(saved ?? '') !== tz) {
      document.cookie = `lb_tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`
      router.refresh()
    }
  }, [router])
  return null
}
