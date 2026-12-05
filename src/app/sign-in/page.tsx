'use client'

import { signIn } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { BrandLogo } from '@/components/brand-logo'
import { DiscordLogo, GoogleLogo } from '@/components/provider-logos'

const ERROR_MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked: 'That email is already used with a different sign-in method.',
  AccessDenied: 'This account has been disabled. Contact support if you believe this is a mistake.',
  Default: 'Something went wrong signing you in. Please try again.',
}

// useSearchParams must sit inside a Suspense boundary, or Next.js fails the static build of this page.
export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInForm />
    </Suspense>
  )
}

function SignInForm() {
  const params = useSearchParams()
  const errorCode = params.get('error')
  const [pendingProvider, setPendingProvider] = useState<string | null>(null)

  async function handleSignIn(provider: 'google' | 'discord') {
    setPendingProvider(provider)
    await signIn(provider, { callbackUrl: '/dashboard' })
  }

  return (
    <main className="signin-page">
      <div className="signin-card">
        <div className="signin-brand">
          <BrandLogo size={56} />
        </div>
        <h1>Lumen Build</h1>
        <p className="signin-tagline">AI websites for Minecraft servers, built in minutes.</p>

        {errorCode && <p className="signin-error">{ERROR_MESSAGES[errorCode] ?? ERROR_MESSAGES.Default}</p>}

        <button
          type="button"
          className="signin-btn signin-btn-google"
          disabled={pendingProvider !== null}
          onClick={() => handleSignIn('google')}
        >
          <GoogleLogo />
          {pendingProvider === 'google' ? 'Connecting…' : 'Continue with Google'}
        </button>

        <button
          type="button"
          className="signin-btn signin-btn-discord"
          disabled={pendingProvider !== null}
          onClick={() => handleSignIn('discord')}
        >
          <DiscordLogo />
          {pendingProvider === 'discord' ? 'Connecting…' : 'Continue with Discord'}
        </button>

        <p className="signin-fine-print">
          By continuing you agree to Lumen&apos;s <a href="/terms">Terms of Service</a> and{' '}
          <a href="/privacy">Privacy Policy</a>.
        </p>
      </div>
    </main>
  )
}
