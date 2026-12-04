# Status

Lumen Build is early and in active development — this page is the honest state, not a feature list
for marketing.

**Want to see it instead of read about it?** [Try the interactive demo](/demo/) — it reproduces the
real app's look and screens and lets you actually click through them (sign in, create a site, chat
with the AI, publish it, browse settings/admin). It runs entirely in your browser with simulated
data — see "What the demo is" below for exactly what that means.

## Built so far (real application code, in `src/`)

- Full database schema: users, OAuth accounts, plans, subscriptions, AI token balances/usage,
  website projects/versions/assets/settings, custom domains, store packages, Tebex integration,
  admin logs.
- Google + Discord sign-in, with server-side admin route protection (re-checked in the database on
  every admin request, not just trusted from a token).
- The core AI generation flow end-to-end: estimate cost → check token balance → call the AI
  provider → settle real usage → save the result as a new, immutable version.
- The builder workspace itself: chat with the AI, a real (not screenshotted) live preview that
  re-renders as the document changes, desktop/mobile preview toggle.
- Version history: every generate/edit call is saved; a History panel lists them and can restore
  any earlier one without ever deleting anything.
- Server info, Tebex store URL, and store package management from the dashboard.
- Publishing: a real public route (`/sites/[subdomain]`) serving a site's current version, with
  live Minecraft server-status (online/offline, player count) fetched server-side from a public
  status API — never faked, never exposed to the browser.
- Dashboard: create, rename, duplicate, and delete website projects; a persistent sidebar
  (Websites, Subscription, Usage & Credits, Account, Admin, Help).
- Subscription page reading real seeded plans, with a beta-safe "request upgrade" flow that logs
  the request for staff to apply manually — it never charges or fakes a plan change.
- Usage & Credits page showing real settled token-usage history, not estimates.
- Account settings (profile, connected OAuth providers, sign out, delete account with cascading
  cleanup).
- Admin dashboard: editable subscription plans, a users table with disable/enable, a recent
  system-logs table — independently re-verified as admin server-side, not just UI-hidden.
- Per-user rate limiting and a global concurrency gate, so one user can't starve everyone else.
- A provider-agnostic AI service layer — the underlying model can change without touching call
  sites.

## Not built yet

- True subdomain DNS (`servername.lumenwebsite.com`) — infrastructure, not application code.
- First-time onboarding flow.
- A templates picker.
- Billing (Stripe is intentionally stubbed out — no real payments yet).

## What the demo is (and isn't)

[`/demo/`](/demo/) is a single static HTML/JS page — no server, no database, no real sign-in. It
exists so the actual look and interaction model can be tried right now, since the real app (below)
needs real hosting to run at all. In the demo:

- "Signing in" just flips a flag in your browser; nothing is sent anywhere.
- The AI chat replies using simple keyword matching (mentioning "store" adds a store section, and
  so on) — it is not a real model call, and it says so in the chat panel itself.
- Everything you do (new sites, publish toggles, chat history, restoring a version) is saved only
  to your browser's local storage. Clear your browser data and it resets; nothing is shared between
  browsers or devices, and none of it touches the real schema described above.

## What the real app is

The actual product (sign-in, the dashboard, the AI builder) is a separate Next.js application in
this repo that needs a real server plus a database and Redis to run; it isn't live yet. See the
repo [README](https://github.com/LumenStudios0/LumenBuild#readme) for how to run it locally or
deploy it (a step-by-step Railway section is in there) — once hosted, it's the same database schema
and AI flow described above, for real, with persistence across devices and real AI generation.

This status page itself is a static marketing/status site, published the same way
[LumenDocs](https://lumenstudio.fyi) is — built and deployed automatically on every push to `main`.
