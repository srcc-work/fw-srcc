import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

console.log(`[Redis] Initializing connection to: ${redisUrl}`);
export const redis = new Redis(redisUrl, {
  // getCache/setCache/delCache already treat Redis as best-effort (try/catch,
  // fall back to a cache miss), so queuing doesn't cost them correctness -
  // only latency during a reconnect, which they already tolerate. But
  // enableOfflineQueue: false previously made chat/notification publish()
  // calls reject immediately on any transient disconnect (Render free-tier
  // services sleep/cold-start), which silently dropped messages - see the
  // 2026-09-22 chat-receive-bug fix in docs/stitch-ui-checklist.md. Queuing
  // (true) buffers those commands and flushes them once reconnected instead
  // of failing instantly, so a brief blip no longer drops a publish outright.
  maxRetriesPerRequest: 1,
  enableOfflineQueue: true,
  // Bounds the worst case reintroduced by enableOfflineQueue: true - without
  // this, a queued command waits indefinitely for reconnect, which could hang
  // any awaited Redis call (not just publish) for as long as an outage lasts,
  // and the offline queue itself has no size cap so a long outage grows it
  // unbounded. A 3s timeout errors a stuck command out (all 3 cache helpers
  // already catch and fall back to a miss; publish call sites already use
  // publishSafe/per-call try-catch) instead of blocking the request forever,
  // while still giving reconnects within a few seconds - the common case for
  // Render free-tier cold starts - a real chance to flush and succeed.
  commandTimeout: 3000,
  retryStrategy(times) {
    const delay = Math.min(times * 50, 2000);
    return delay;
  }
});

redis.on('connect', () => {
  console.log('[Redis] Connected to Redis server successfully.');
});

redis.on('error', (err) => {
  console.error('[Redis] Connection error:', err.message);
});

export async function getCache<T>(key: string): Promise<T | null> {
  try {
    const data = await redis.get(key);
    if (!data) return null;
    return JSON.parse(data) as T;
  } catch (err: any) {
    console.warn(`[Redis Cache Get Error] Key: ${key}:`, err.message);
    return null;
  }
}

export async function setCache(key: string, value: any, ttlSeconds?: number): Promise<void> {
  try {
    const serialized = JSON.stringify(value);
    if (ttlSeconds) {
      await redis.setex(key, ttlSeconds, serialized);
    } else {
      await redis.set(key, serialized);
    }
  } catch (err: any) {
    console.warn(`[Redis Cache Set Error] Key: ${key}:`, err.message);
  }
}

export async function delCache(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch (err: any) {
    console.warn(`[Redis Cache Del Error] Key: ${key}:`, err.message);
  }
}

export async function invalidateCachePattern(pattern: string): Promise<void> {
  try {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
      console.log(`[Redis Invalidation] Cleared keys matching pattern "${pattern}":`, keys);
    }
  } catch (err: any) {
    console.warn(`[Redis Cache Invalidate Pattern Error] Pattern: ${pattern}:`, err.message);
  }
}
