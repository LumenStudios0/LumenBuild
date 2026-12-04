# Status

Lumen Build is early and in active development — this page is the honest state, not a feature list
for marketing.

## Built so far

- Full database schema: users, OAuth accounts, plans, subscriptions, AI token balances/usage,
  website projects/versions/assets/settings, custom domains, store packages, Tebex integration,
  admin logs.
- Google + Discord sign-in, with server-side admin route protection.
- The core AI generation flow end-to-end: estimate cost → check token balance → call the AI
  provider → settle real usage → save the result as a new version.
- A provider-agnostic AI service layer — the underlying model can change without touching call sites.
- Per-user rate limiting and a global concurrency gate, so one user can't starve everyone else.
- A dashboard: create, duplicate, and delete website projects.
- Seeded Free / Pro / Ultimate plans — editable later without a code change.

## Not built yet

- The actual builder workspace — chat with the AI and see a live preview update.
- Visual section-by-section editing.
- Minecraft server-status polling on published sites.
- The in-builder store / Tebex checkout UI.
- Publishing to a subdomain, plus custom domain verification.
- Billing (Stripe is intentionally stubbed out — no real payments yet).
- The admin dashboard UI.

## What this site is

This page is a static marketing/status site, published the same way
[LumenDocs](https://lumenstudio.fyi) is — built and deployed automatically on every push to `main`.
The actual product (sign-in, the dashboard, the AI builder) is a separate Next.js application in
this repo that needs a real server plus a database and Redis to run; it isn't live yet. See the
repo [README](https://github.com/LumenStudios0/LumenBuild#readme) for how to run it locally or
deploy it to a host that can run a persistent Node server.
