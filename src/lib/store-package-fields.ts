import { z } from 'zod'
import { isSafeHttpsUrl } from '@/lib/url-safety'

// Shared rules for a store package. Used by the create and update routes so both agree.
export const MAX_PRICE_CENTS = 10_000_000 // $100,000

export const packageFields = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(500).optional().nullable(),
  priceCents: z.number().int().min(0).max(MAX_PRICE_CENTS),
  compareAtCents: z.number().int().min(1).max(MAX_PRICE_CENTS).optional().nullable(),
  badge: z.string().trim().max(24).optional().nullable(),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .refine((v) => !v || isSafeHttpsUrl(v), 'The image link must start with https://'),
  featured: z.boolean().optional(),
  visible: z.boolean().optional(),
  globalLimit: z.number().int().min(1).max(1_000_000).optional().nullable(),
  deliveryCommands: z
    .array(z.string().trim().min(1).max(300).refine((c) => !/[\r\n]/.test(c), 'One command per line'))
    .max(20)
    .optional(),
})

/** Returns an error message when the "was" price is not above the real price, otherwise null. */
export function checkPriceOrder(priceCents: number, compareAtCents: number | null | undefined): string | null {
  if (compareAtCents && compareAtCents <= priceCents) return 'The "was" price must be higher than the price'
  return null
}
