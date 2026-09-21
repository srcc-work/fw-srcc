import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

console.log(`[Redis] Initializing connection to: ${redisUrl}`);
export const redis = new Redis(redisUrl, {
  // Every call site already treats Redis as best-effort (getCache/setCache/delCache
  // wrap in try/catch and fall back to a cache miss) - but the old config still
  // queued commands and retried with backoff while disconnected, so a request
  // could block for seconds per cache lookup instead of failing immediately.
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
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
