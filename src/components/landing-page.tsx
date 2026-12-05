import Link from 'next/link'
import { BrandLogo } from '@/components/brand-logo'
import { feeBpsForTier, feePercentLabel } from '@/lib/store-fees'

export interface LandingPlan {
  id: string
  name: string
  tier: string
  priceCentsMonthly: number
  monthlyCredits: number
  maxWebsites: number
}

const FEATURES = [
  {
    title: 'AI website builder',
    body: 'Describe your server and get a full multi-page site: news, rules, vote links, store and more. Edit any section in the builder.',
  },
  {
    title: 'A store with your own layout',
    body: 'Categories, options, sale limits, badges, sold-out tags and three storefront styles. Preview it on desktop and phone before publishing.',
  },
  {
    title: 'Automatic delivery',
    body: 'When someone buys, the LumenBuild plugin runs your commands on the server. Each delivery is held in a queue until your server confirms it, and you can see any that failed.',
  },
  {
    title: 'Wallet and revenue',
    body: 'See today, the past week, month and year, your best sellers, recent sales, and what Stripe has paid out or is still settling.',
  },
  {
    title: 'Paid directly to you',
    body: 'Connect your own Stripe account. Buyers pay you, and payouts go to your bank on Stripe\'s schedule.',
  },
  {
    title: 'Staff and support',
    body: 'Open support tickets with attachments right from your dashboard, and get help from the LumenBuild team.',
  },
]

const STEPS = [
  { title: 'Describe your server', body: 'Name, version, IP, and what makes it different. Tell the builder what you want.' },
  { title: 'Generate and edit', body: 'Get a first draft in minutes. Change text, images, pages and the store any time.' },
  { title: 'Connect Stripe and sell', body: 'Link your Stripe account, publish, and start selling. Fees are shown before you pay.' },
]

const FAQ = [
  {
    q: 'What does it cost to sell?',
    a: 'Your plan sets our fee on each store sale: 0.5% on Ultimate and Ultra, 3% on Pro and Free. Stripe\'s card processing fee is paid from your balance. Your dashboard shows both before you sell.',
  },
  {
    q: 'Can I cancel any time?',
    a: 'Yes. Cancel from your subscription page. Your plan stays active until the end of the period you have paid for.',
  },
  {
    q: 'What is your refund policy?',
    a: 'Store sales are final unless a listed error happened, such as a duplicate charge or an item that was paid for but not delivered because of a fault in our system. Subscriptions are not refunded for part-periods except for listed errors.',
  },
  {
    q: 'Are you affiliated with Mojang or Minecraft?',
    a: 'No. LumenBuild is an independent service. Minecraft is a trademark of Mojang Studios.',
  },
  {
    q: 'Do my buyers need an account?',
    a: 'No. Buyers pick a package, enter their Minecraft name, and pay through Stripe Checkout.',
  },
]

export function LandingPage({ plans }: { plans: LandingPlan[] }) {
  return (
    <div className="home">
      <header className="home-nav">
        <Link href="/" className="home-brand">
          <BrandLogo size={26} /> LumenBuild
        </Link>
        <nav className="home-nav-links" aria-label="Main">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#plans">Plans</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="home-nav-actions">
          <Link href="/sign-in" className="home-link">
            Sign in
          </Link>
          <Link href="/sign-in" className="home-button">
            Start building
          </Link>
        </div>
      </header>

      <section className="home-hero">
        <div className="home-hero-copy">
          <p className="home-eyebrow">For Minecraft server owners</p>
          <h1>Your server&apos;s website and store, built in minutes.</h1>
          <p className="home-lede">
            Describe your server and get a full website with a store. Sell ranks, kits and perks, and have them delivered to
            players automatically.
          </p>
          <div className="home-cta-row">
            <Link href="/sign-in" className="home-button">
              Start building
            </Link>
            <a href="#plans" className="home-button home-button-ghost">
              See plans
            </a>
          </div>
        </div>
        <div className="home-hero-visual" aria-hidden="true">
          <div className="home-window">
            <div className="home-window-bar">
              <span />
              <span />
              <span />
            </div>
            <div className="home-window-body">
              <div className="home-mock-banner">Your Server</div>
              <div className="home-mock-row">
                <div className="home-mock-card" />
                <div className="home-mock-card" />
                <div className="home-mock-card" />
              </div>
              <div className="home-mock-line" />
              <div className="home-mock-line short" />
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="home-section">
        <h2>Everything a server store needs</h2>
        <div className="home-feature-grid">
          {FEATURES.map((f) => (
            <article key={f.title} className="home-feature">
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="how" className="home-section home-steps-section">
        <h2>How it works</h2>
        <ol className="home-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="home-step-number">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="plans" className="home-section">
        <h2>Plans</h2>
        <p className="home-section-sub">Pick a plan and change it any time. Every plan shows the store fee it charges.</p>
        <div className="home-plan-grid">
          {plans.map((plan) => (
            <article key={plan.id} className="home-plan">
              <h3>{plan.name}</h3>
              <p className="home-plan-price">
                {plan.priceCentsMonthly === 0 ? 'Free' : `$${(plan.priceCentsMonthly / 100).toFixed(2)}`}
                {plan.priceCentsMonthly > 0 && <span> / month</span>}
              </p>
              <ul>
                <li>{plan.monthlyCredits.toLocaleString()} AI credits a month</li>
                <li>
                  {plan.maxWebsites} website{plan.maxWebsites === 1 ? '' : 's'}
                </li>
                <li>Store sales: {feePercentLabel(feeBpsForTier(plan.tier))} fee, plus Stripe&apos;s card fee</li>
              </ul>
              <Link href="/sign-in" className="home-button home-button-ghost">
                Choose {plan.name}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section id="faq" className="home-section">
        <h2>Questions</h2>
        <div className="home-faq">
          {FAQ.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="home-closing">
        <h2>Your store is one afternoon away.</h2>
        <Link href="/sign-in" className="home-button">
          Start building
        </Link>
      </section>

      <footer className="home-footer">
        <div className="home-footer-links">
          <Link href="/legal/terms">Terms of Service</Link>
          <Link href="/legal/refund-policy">Refund Policy</Link>
          <Link href="/legal/privacy">Privacy Policy</Link>
          <Link href="/legal/owner-agreement">Store Owner Agreement</Link>
        </div>
        <p>LumenBuild is an independent service and is not affiliated with Mojang Studios or Microsoft.</p>
      </footer>
    </div>
  )
}
