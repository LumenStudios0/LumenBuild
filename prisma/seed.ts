import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

// Starting values from the spec. All of this is meant to be changed later from the admin
// dashboard (see src/app/admin/plans/page.tsx) without touching code - this seed only establishes
// the three rows the first time the database is set up.
async function main() {
  await db.subscriptionPlan.upsert({
    where: { tier: 'FREE' },
    update: {},
    create: {
      tier: 'FREE',
      name: 'Free',
      priceCentsMonthly: 0,
      monthlyTokens: 25_000,
      tokenRefillHours: 24 * 30, // resets monthly
      maxWebsites: 1,
      storageBytesLimit: BigInt(500) * BigInt(1024 * 1024),
      removesLumenBranding: false,
      customDomainAllowed: false,
      priorityGeneration: false,
      analyticsEnabled: false,
      features: [
        '25,000 AI tokens / month',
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
      monthlyTokens: 300_000,
      tokenRefillHours: 24 * 30, // resets monthly
      maxWebsites: 1,
      storageBytesLimit: BigInt(5) * BigInt(1024 * 1024 * 1024),
      removesLumenBranding: true,
      customDomainAllowed: true,
      priorityGeneration: true,
      analyticsEnabled: false,
      features: [
        '300,000 AI tokens / month',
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
      monthlyTokens: 1_000_000,
      tokenRefillHours: 24 * 30, // resets monthly
      maxWebsites: 1_000, // "multiple websites", enforced practically by storage/fair-use, not a hard wall
      storageBytesLimit: BigInt(500) * BigInt(1024 * 1024 * 1024), // generous ceiling behind "unlimited, fair-use"
      removesLumenBranding: true,
      customDomainAllowed: true,
      priorityGeneration: true,
      analyticsEnabled: true,
      features: [
        '1,000,000 AI tokens / month',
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
      monthlyTokens: 2_000_000,
      // The one plan that doesn't refill monthly - see tokenRefillHours on the model and
      // maybeResetTokenBalance() in src/lib/tokens.ts, which reads this instead of assuming 30 days.
      tokenRefillHours: 4,
      maxWebsites: 1_000, // same "multiple websites" ceiling as Ultimate
      storageBytesLimit: BigInt(2) * BigInt(1024 * 1024 * 1024 * 1024), // 2 TB ceiling behind "unlimited, fair-use"
      removesLumenBranding: true,
      customDomainAllowed: true,
      priorityGeneration: true,
      analyticsEnabled: true,
      features: [
        '2,000,000 AI tokens, resetting every 4 hours',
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
