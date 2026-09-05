import { redis } from './redis';

export function clientIp(headers: any): string {
  const fwd = headers?.['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return headers?.['x-real-ip'] || 'unknown';
}

/**
 * Fixed-window Redis counter. Fails OPEN (allows the request) if Redis is
 * unreachable — same tradeoff authMiddleware makes for role caching: a
 * throttling outage degrading to "no throttle" beats taking down every
 * public endpoint platform-wide because Redis hiccuped.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  if (process.env.NODE_ENV !== 'production') {
    return { allowed: true, remaining: limit, retryAfterSeconds: 0 };
  }
  const redisKey = `ratelimit:${key}`;
  try {
    const count = await redis.incr(redisKey);
    if (count === 1) {
      await redis.expire(redisKey, windowSeconds);
    }
    if (count > limit) {
      const ttl = await redis.ttl(redisKey);
      return { allowed: false, remaining: 0, retryAfterSeconds: ttl > 0 ? ttl : windowSeconds };
    }
    return { allowed: true, remaining: Math.max(0, limit - count), retryAfterSeconds: 0 };
  } catch (err: any) {
    console.warn(`[RateLimit] Redis error for key "${redisKey}", failing open:`, err.message);
    return { allowed: true, remaining: limit, retryAfterSeconds: 0 };
  }
}

/**
 * Elysia handler helper: call at the top of a public/unauthenticated route.
 * Keys by IP + an endpoint-specific suffix so limits are per-route, and
 * (when given) also by a body field like email so one IP can't hammer many
 * different target emails, and one email can't be hammered from many IPs.
 */
export async function enforceRateLimit(params: {
  set: any;
  ip: string | undefined;
  routeKey: string;
  limit: number;
  windowSeconds: number;
  extraKey?: string;
}): Promise<{ blocked: false } | { blocked: true; response: any }> {
  const { set, ip, routeKey, limit, windowSeconds, extraKey } = params;
  const ipKey = `${routeKey}:ip:${ip || 'unknown'}`;
  const ipResult = await checkRateLimit(ipKey, limit, windowSeconds);
  if (!ipResult.allowed) {
    set.status = 429;
    return {
      blocked: true,
      response: { success: false, error: `Too many requests. Try again in ${ipResult.retryAfterSeconds}s.` },
    };
  }

  if (extraKey) {
    const extraResult = await checkRateLimit(`${routeKey}:key:${extraKey}`, limit, windowSeconds);
    if (!extraResult.allowed) {
      set.status = 429;
      return {
        blocked: true,
        response: { success: false, error: `Too many requests. Try again in ${extraResult.retryAfterSeconds}s.` },
      };
    }
  }

  return { blocked: false };
}
