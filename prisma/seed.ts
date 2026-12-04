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

  console.log('Seeded subscription plans: FREE, PRO, ULTIMATE')
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
