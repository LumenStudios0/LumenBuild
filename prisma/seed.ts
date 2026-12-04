import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

// Starting values from the spec. All of this is meant to be changed later from the admin
// dashboard (see src/app/admin/plans/page.tsx) without touching code - this seed only establishes
// the four rows the first time the database is set up.
//
// monthlyCredits are "credits", not raw LLM tokens - converted from the old token allowances at
// 10,000 old tokens = 1 new credit (1,000,000 old = 100 new), per src/lib/ai/models.ts. What a
// credit actually buys depends on which model is used: Gemini Flash 2.5 is the baseline (1 credit
// = 10,000 tokens' worth of generation), Claude Haiku burns about 3x faster, and Claude Sonnet
// about 10x faster - so the same balance goes a lot further on the cheaper model.
//
// Despite the field name, every plan but Ultra now refills daily (tokenRefillHours: 24), not
// monthly - Ultra keeps its own 4-hour cadence. "monthlyCredits"/"monthlyAllowance" are just the
// per-refill-period amount; see tokenRefillHours on each plan below for how often that is.
async function main() {
  await db.subscriptionPlan.upsert({
    where: { tier: 'FREE' },
    update: {},
    create: {
      tier: 'FREE',
      name: 'Free',
      priceCentsMonthly: 0,
      monthlyCredits: 3,
      tokenRefillHours: 24, // resets daily
      allowedModels: ['gemini-flash-2.5'],
      maxWebsites: 1,
      storageBytesLimit: BigInt(500) * BigInt(1024 * 1024),
      removesLumenBranding: false,
      customDomainAllowed: false,
      priorityGeneration: false,
      analyticsEnabled: false,
      features: [
        '3 AI credits / day',
        'Gemini Flash 2.5 AI model',
        '1 website',
        '500 MB storage',
        'Basic themes',
        'Tebex integration',
        'Basic hosting',
        'Lumen branding on published sites',
      ],
    },
  })

  await db.subscriptionPlan.upsert({
    where: { tier: 'PRO' },
    update: {},
    create: {
      tier: 'PRO',
      name: 'Pro',
      priceCentsMonthly: 499,
      monthlyCredits: 30,
      tokenRefillHours: 24, // resets daily
      allowedModels: ['gemini-flash-2.5', 'claude-haiku'],
      maxWebsites: 1,
      storageBytesLimit: BigInt(5) * BigInt(1024 * 1024 * 1024),
      removesLumenBranding: true,
      customDomainAllowed: true,
      priorityGeneration: true,
      analyticsEnabled: false,
      features: [
        '30 AI credits / day',
        'Switch between Gemini Flash 2.5 and Claude Haiku any time',
        '5 GB storage',
        'Premium themes',
        'Advanced animations',
        'Custom domain support',
        'Live player counts and server status',
        'Custom store layouts',
        'Remove Lumen branding',
        'Priority AI generation',
      ],
    },
  })

  await db.subscriptionPlan.upsert({
    where: { tier: 'ULTIMATE' },
    update: {},
    create: {
      tier: 'ULTIMATE',
      name: 'Ultimate',
      priceCentsMonthly: 999,
      monthlyCredits: 100,
      tokenRefillHours: 24, // resets daily
      allowedModels: ['gemini-flash-2.5', 'claude-haiku', 'claude-sonnet'],
      maxWebsites: 1_000, // "multiple websites", enforced practically by storage/fair-use, not a hard wall
      storageBytesLimit: BigInt(500) * BigInt(1024 * 1024 * 1024), // generous ceiling behind "unlimited, fair-use"
      removesLumenBranding: true,
      customDomainAllowed: true,
      priorityGeneration: true,
      analyticsEnabled: true,
      features: [
        '100 AI credits / day',
        'Claude Sonnet, Claude Haiku and Gemini Flash 2.5 - pick any model',
        'Multiple websites',
        'Unlimited storage, fair use applies',
        'All Pro features',
        'Advanced AI website editing',
        'Custom sections and layouts',
        'Website analytics',
        'Premium support',
      ],
    },
  })

  await db.subscriptionPlan.upsert({
    where: { tier: 'ULTRA' },
    update: {},
    create: {
      tier: 'ULTRA',
      name: 'Ultra',
      priceCentsMonthly: 4000,
      monthlyCredits: 200,
      // The one plan that doesn't refill monthly - see tokenRefillHours on the model and
      // maybeResetCreditBalance() in src/lib/tokens.ts, which reads this instead of assuming 30 days.
      tokenRefillHours: 4,
      allowedModels: ['gemini-flash-2.5', 'claude-haiku', 'claude-sonnet'],
      maxWebsites: 1_000, // same "multiple websites" ceiling as Ultimate
      storageBytesLimit: BigInt(2) * BigInt(1024 * 1024 * 1024 * 1024), // 2 TB ceiling behind "unlimited, fair-use"
      removesLumenBranding: true,
      customDomainAllowed: true,
      priorityGeneration: true,
      analyticsEnabled: true,
      features: [
        '200 AI credits, resetting every 4 hours',
        'Claude Sonnet, Claude Haiku and Gemini Flash 2.5 - pick any model',
        'Multiple websites',
        'Unlimited storage, fair use applies',
        'All Ultimate features',
        'Highest-priority AI generation queue',
        'Dedicated Discord support channel',
        'Priority 1:1 onboarding with Lumen Studios',
        'Early access to new features',
      ],
    },
  })

  console.log('Seeded subscription plans: FREE, PRO, ULTIMATE, ULTRA')
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
