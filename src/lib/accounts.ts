import { db } from '@/lib/db'

/**
 * Runs exactly once per new user, right after NextAuth's adapter creates their row (see the
 * `createUser` event in src/lib/auth.ts). Sets them up on the Free plan with a starting credit
 * balance. Everything here is server-only and never driven by a client-supplied value.
 */
export async function provisionNewUser(userId: string) {
  const freePlan = await db.subscriptionPlan.findUnique({ where: { tier: 'FREE' } })
  if (!freePlan) {
    throw new Error(
      'No FREE subscription plan exists in the database yet - run `npm run db:seed` before accepting sign-ups.',
    )
  }

  const now = new Date()
  const periodEnd = new Date(now.getTime() + freePlan.tokenRefillHours * 60 * 60 * 1000)

  await db.$transaction([
    db.userSubscription.create({
      data: {
        userId,
        planId: freePlan.id,
        status: 'ACTIVE',
        renewsAt: periodEnd,
      },
    }),
    db.aiCreditBalance.create({
      data: {
        userId,
        monthlyAllowance: freePlan.monthlyCredits,
        refillIntervalHours: freePlan.tokenRefillHours,
        creditsUsed: 0,
        periodStart: now,
        periodEnd,
      },
    }),
    db.paymentIntegrationStatus.create({
      data: { userId, billingMode: 'BETA_PLACEHOLDER' },
    }),
    db.systemLog.create({
      data: { userId, category: 'AUTH', message: 'New account provisioned on Free plan' },
    }),
  ])
}
