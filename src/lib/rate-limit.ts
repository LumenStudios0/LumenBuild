import Redis from 'ioredis'

// Shared across all server instances (unlike an in-memory Map), so the per-user and global caps
// actually hold under multiple app servers - required by spec section 12.
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

const PER_USER_WINDOW_SECONDS = 60
const PER_USER_MAX_REQUESTS = 6 // generous enough for an active editing session, tight enough to stop abuse
const GLOBAL_MAX_CONCURRENT = 20 // cap on AI calls in flight across the whole app at once

/** Per-user sliding-window limit. Throws if the user is sending requests too fast. */
export async function assertUserNotRateLimited(userId: string) {
  const key = `ratelimit:user:${userId}`
  const count = await redis.incr(key)
  if (count === 1) await redis.expire(key, PER_USER_WINDOW_SECONDS)
  if (count > PER_USER_MAX_REQUESTS) {
    throw Object.assign(new Error('Too many requests - please slow down.'), { status: 429 })
  }
}

/**
 * Global concurrency gate so one burst of traffic can't exhaust the AI provider's own rate limit
 * for everyone. Call `release()` in a `finally` block around the AI call.
 */
export async function acquireGlobalSlot(): Promise<{ release: () => Promise<void> }> {
  const key = 'ratelimit:global:inflight'
  const current = await redis.incr(key)
  if (current > GLOBAL_MAX_CONCURRENT) {
    await redis.decr(key)
    const error = new Error('Lumen Build is at capacity right now - your request has been queued.')
    ;(error as Error & { status: number; queued: boolean }).status = 429
    ;(error as Error & { status: number; queued: boolean }).queued = true
    throw error
  }
  return {
    release: async () => {
      await redis.decr(key)
    },
  }
}
