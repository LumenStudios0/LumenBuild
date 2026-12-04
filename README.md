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
   providers' keys - `AI_API_KEY` (OpenAI) and `GOOGLE_AI_API_KEY` (Gemini; `GOOGLE_AI_API_KEY_2`
   optional, used as a fallback if the first is rate-limited). Which key a given request uses is
   chosen by the model the user picked (see `src/lib/ai/models.ts`), not by a single global switch.
2. `npm install`
3. `npm run db:generate && npm run db:migrate`
4. `npm run db:seed` — creates the Free/Pro/Ultimate plan rows. Do this before anyone signs up;
   sign-in will fail without it (see `src/lib/accounts.ts`).
5. `npm run dev`

## Status site (published)

`docs/` is a small VitePress site — a public status/landing page, not the product itself — built
and deployed to GitHub Pages on every push to `main` via `.github/workflows/deploy-pages.yml`,
the exact same mechanism [LumenDocs](https://github.com/LumenStudios0/LumenDocs) uses for its own
docs site. No secrets or external accounts needed; GitHub Pages just needs to be turned on once for
this repo (Settings → Pages → Source: GitHub Actions), and it's live at
`https://lumenstudios0.github.io/LumenBuild/`.

**This only publishes the status page, not the running app.** VitePress builds static HTML — it
can't run the sign-in flow, the dashboard, or the AI generation routes in this repo, which need a
live Node server, Postgres, and Redis. Those are regular Next.js code in `src/`, unaffected by any
of this; when you're ready to actually run the product, see "Setup" above for local dev, or deploy
it to a host that can run a persistent Node server (Railway, Render, Fly.io, etc.) — ask and I can
wire up that pipeline the same way, once you've picked one and I can confirm it got live.

## Deploying the actual app (Railway)

The repo is set up for this already (`railway.json`, and `build`/`start` in `package.json` run
`prisma generate`/`prisma migrate deploy` automatically), but creating the account, connecting
GitHub, and typing in secrets has to happen in Railway's own dashboard - not something that can be
done from here. Steps:

1. Sign up at [railway.app](https://railway.app) (GitHub login is easiest since this repo is
   already on GitHub).
2. **New Project → Deploy from GitHub repo** → pick `LumenStudios0/LumenBuild`.
3. In that same project, **+ New → Database → Add PostgreSQL**, and **+ New → Database → Add
   Redis**. Railway wires `DATABASE_URL`/`REDIS_URL` into your app service automatically if you
   reference them as variables (`${{Postgres.DATABASE_URL}}` / `${{Redis.REDIS_URL}}` in the app
   service's Variables tab - Railway autocompletes these).
4. On the app service → **Variables**, add everything else from `.env.example` that isn't the
   database/Redis URLs: `NEXTAUTH_URL` (your Railway-given domain, e.g.
   `https://lumenbuild-production.up.railway.app`), `NEXTAUTH_SECRET` (generate with
   `openssl rand -base64 32`), the Google/Discord OAuth credentials (see below - their redirect
   URIs need this same Railway URL), and your AI provider keys: `AI_API_KEY` (OpenAI) and
   `GOOGLE_AI_API_KEY`/`GOOGLE_AI_API_KEY_2` (Gemini). `AI_PROVIDER`/`AI_MODEL` are optional -
   only set them to force every call onto one provider/model for testing.
5. Deploy. Railway builds with Nixpacks (it detects Next.js automatically), runs the build, then
   `npm run start`, which applies any pending Prisma migrations before the server comes up.
6. Once it's live, run the seed script once (Railway → your service → the "⋮" menu has
   **Run a command**, or use the Railway CLI): `npm run db:seed` — this creates the three
   subscription plan rows (Free/Pro/Ultimate) the Subscription page reads.
7. A custom domain (and later, Cloudflare in front of it for DNS/SSL) is a separate step after
   this: Railway → app service → **Settings → Networking → Custom Domain**, then point your
   domain's DNS at the CNAME Railway gives you.

Nothing above touches the GitHub Pages status site - they're two separate deployments from the
same repo (the static page stays on GitHub Pages; the real app goes to Railway).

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
