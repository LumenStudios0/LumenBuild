# Lumen Build

AI-powered website builder for Minecraft server owners, under the Lumen brand.

## Status

This is an early, in-progress scaffold, not a finished product. Built in a sandboxed environment
with no package registry or database access, so **nothing in this repo has been installed, run, or
tested yet** - treat every file as a first draft to verify once you have a real dev environment.

**Done so far:**
- Database schema (`prisma/schema.prisma`) covering users, OAuth accounts, plans, subscriptions,
  token balances/usage, website projects/versions/assets/settings, custom domains, store packages,
  Tebex integration, payment status, admin action logs, system logs.
- Google + Discord OAuth via NextAuth, with server-side admin route protection (`src/middleware.ts`).
- The core AI token metering flow end-to-end: estimate → check balance → call provider → settle
  real usage → save result (`src/lib/tokens.ts`, `src/app/api/websites/[id]/generate/route.ts`).
- Provider-agnostic AI service layer (`src/lib/ai/service.ts`) - swap `AI_PROVIDER`/`AI_MODEL` in
  `.env` without touching call sites.
- Per-user rate limiting + a global concurrency gate (`src/lib/rate-limit.ts`).
- Dashboard: website list, create/duplicate/delete (`src/app/dashboard/`).
- Seed script for the Free/Pro/Ultimate plans (`prisma/seed.ts`) - admin-editable afterward, not
  hardcoded into the app logic.

**Not built yet** (tracked as open tasks): the builder workspace (AI chat + live preview), visual
section editing, Minecraft server-status polling, the store/Tebex UI, publishing + subdomain
hosting, custom domain verification, the beta Stripe placeholder screens, and the admin dashboard
UI. The architecture above is designed to support all of them without rework.

## Setup

1. `cp .env.example .env` and fill in: a Postgres `DATABASE_URL`, a `NEXTAUTH_SECRET` (`openssl rand
   -base64 32`), Google and Discord OAuth app credentials, a Redis `REDIS_URL`, and your AI
   provider's `AI_API_KEY`.
2. `npm install`
3. `npm run db:generate && npm run db:migrate`
4. `npm run db:seed` — creates the Free/Pro/Ultimate plan rows. Do this before anyone signs up;
   sign-in will fail without it (see `src/lib/accounts.ts`).
5. `npm run dev`

## Deployment

Set up once; after that, every push to `main` deploys automatically — the same pattern
[LumenDocs](https://github.com/LumenStudios0/LumenDocs) uses for its Cloudflare Worker (a CLI
driven by a repo secret, triggered by `.github/workflows/deploy.yml` on push to `main`). Here the
host is [Railway](https://railway.app) instead of Cloudflare, because this app needs a persistent
Node server plus Postgres and Redis — not something a static host or edge Worker can run.

1. Create a Railway project (`railway.app/new`) and add three services to it: this repo
   (Railway auto-detects Next.js via Nixpacks, using `railway.json`'s build/start commands),
   a **Postgres** plugin, and a **Redis** plugin.
2. In the web service's Variables tab, set everything from `.env.example`: point `DATABASE_URL` /
   `REDIS_URL` at the plugins Railway just created (Railway exposes these as reference variables),
   generate `NEXTAUTH_SECRET` (`openssl rand -base64 32`), set `NEXTAUTH_URL` to the service's
   Railway domain, and add the Google/Discord OAuth and AI provider credentials.
3. Create a Railway **project token** (project Settings → Tokens) and add it to this GitHub repo
   as an Actions secret named `RAILWAY_TOKEN` (repo Settings → Secrets and variables → Actions).
4. Run the seed once against the live database (`railway run npm run db:seed`) so the Free/Pro/
   Ultimate plans exist before anyone signs up.
5. Push to `main`. The workflow builds, deploys to Railway, and runs `prisma migrate deploy`
   against the live database — no manual deploy step after that, matching how LumenDocs's worker
   redeploys itself on every push once `CLOUDFLARE_API_TOKEN` is set.

Until `RAILWAY_TOKEN` is set, the workflow still builds and type-checks on every push (catching
breakage early) but fails loudly at the deploy step instead of silently no-op'ing.

## OAuth app setup

- **Google**: Google Cloud Console → Credentials → OAuth client ID (Web application). Authorized
  redirect URI: `<NEXTAUTH_URL>/api/auth/callback/google`.
- **Discord**: Discord Developer Portal → your app → OAuth2. Redirect URI:
  `<NEXTAUTH_URL>/api/auth/callback/discord`.

## Architecture notes

- **Never trust the client for tokens, ownership, or plan limits.** Every check in
  `src/lib/tokens.ts` and the `/api/websites/*` routes reads straight from the database on each
  request.
- **AI provider is swappable.** Only `src/lib/ai/service.ts` imports an SDK directly; everything
  else calls `callAiProvider()`.
- **Secrets stay server-side.** `AI_API_KEY`, `STRIPE_SECRET_KEY`, DB/Redis URLs are only read in
  server components, route handlers, and `src/lib/*` - never in a `'use client'` file.
- Stripe is deliberately **not wired up** per the spec - `PaymentIntegrationStatus.billingMode`
  defaults to `BETA_PLACEHOLDER` and no code path collects or stores card/bank details.
