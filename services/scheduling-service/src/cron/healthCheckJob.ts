import { lt } from 'drizzle-orm';
import { db } from '../../../shared/db';
import { serviceHealthChecks } from '../../../shared/schema';
import { redis } from '../../../shared/redis';
import { MONITOR_TARGETS } from '../platformMonitorTargets';

// Matches getServiceHealthAdmin's clamp (platformControllers.ts) -- the
// viewer can never ask for more than 168 hours back, so nothing older than
// that is ever read. Without this, service_health_checks grows forever
// (14 targets x every 5 min = ~4000 rows/day) for data nobody can see.
const MAX_RETENTION_HOURS = 168;

const TIMEOUT_MS = 5000;

const STATUSPAGE_URLS: Record<string, string> = {
  cloudflare: 'https://www.cloudflarestatus.com/api/v2/status.json',
  livekit: 'https://status.livekit.io/api/v2/status.json',
};

type CheckResult = { serviceName: string; status: 'up' | 'down'; responseTimeMs: number };

async function checkHttp(name: string, url: string): Promise<CheckResult> {
  const start = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const responseTimeMs = Date.now() - start;
    // Frontends may 307-redirect (e.g. "/" -> "/dashboard" behind auth) - that's
    // still a live, responding server, not a down one. Only treat 5xx/network
    // failure as down.
    return { serviceName: name, status: res.status < 500 ? 'up' : 'down', responseTimeMs };
  } catch (e) {
    return { serviceName: name, status: 'down', responseTimeMs: Date.now() - start };
  }
}

async function checkRedis(): Promise<CheckResult> {
  const start = Date.now();
  try {
    await redis.ping();
    return { serviceName: 'redis', status: 'up', responseTimeMs: Date.now() - start };
  } catch (e) {
    return { serviceName: 'redis', status: 'down', responseTimeMs: Date.now() - start };
  }
}

// StatusPage.io-powered pages (Render, Cloudflare, LiveKit all use it) share
// this exact response shape: status.indicator is 'none'|'minor'|'major'|'critical'.
// Treat 'minor' as still up - that's usually a partial/cosmetic degradation,
// not the provider itself being down; only major/critical count as down.
async function checkStatusPage(name: string, url: string): Promise<CheckResult> {
  const start = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const responseTimeMs = Date.now() - start;
    if (!res.ok) return { serviceName: name, status: 'down', responseTimeMs };
    const data = await res.json();
    const indicator = data?.status?.indicator;
    const isDown = indicator === 'major' || indicator === 'critical';
    return { serviceName: name, status: isDown ? 'down' : 'up', responseTimeMs };
  } catch (e) {
    return { serviceName: name, status: 'down', responseTimeMs: Date.now() - start };
  }
}

async function checkOne(target: (typeof MONITOR_TARGETS)[number]): Promise<CheckResult> {
  if (target.name === 'redis') return checkRedis();
  if (STATUSPAGE_URLS[target.name]) return checkStatusPage(target.name, STATUSPAGE_URLS[target.name]);
  if (target.checkUrl) return checkHttp(target.name, target.checkUrl);
  // Shouldn't happen given the registry, but never let an unrecognized entry
  // silently skip - record it as down rather than vanish from the grid.
  return { serviceName: target.name, status: 'down', responseTimeMs: 0 };
}

// Pings every target in MONITOR_TARGETS (5 backend services, 6 frontends,
// Redis, and 2 third-party platform status pages) every 5 minutes and records
// one row per target into service_health_checks, feeding the admin Platform
// Status tab's live grid + per-service uptime graphs. Mirrors
// recordingCleanupJob.ts's shape: per-target try/catch so one failing target
// never blocks the rest.
//
// Deliberately NOT node-cron: something in this container was invoking a
// health-check pass twice per 5-minute window (~25s apart), producing
// spurious 'down' rows for the backend loopback targets. Switching from
// node-cron's '*/5 * * * *' pattern to a plain setInterval ruled out a
// pattern-matching double-fire in the cron library, but the duplicate write
// PERSISTED afterward with the same wall-clock-aligned timing, independent
// of this process's actual boot/interval phase - meaning the second write
// isn't coming from this function at all, and remains unexplained. Given
// that, getServiceHealthAdmin (platformControllers.ts) now requires two
// consecutive 'down' rows before reporting a target as down, so the admin
// grid stays accurate regardless of this still-unresolved duplicate writer.
const INTERVAL_MS = 5 * 60 * 1000;

async function runHealthChecks() {
  for (const target of MONITOR_TARGETS) {
    try {
      const result = await checkOne(target);
      await db.insert(serviceHealthChecks).values(result);
    } catch (e) {
      console.error(`[HealthCheck] Failed to record check for ${target.name}:`, e);
    }
  }

  try {
    const cutoff = new Date(Date.now() - MAX_RETENTION_HOURS * 60 * 60 * 1000);
    await db.delete(serviceHealthChecks).where(lt(serviceHealthChecks.checkedAt, cutoff));
  } catch (e) {
    console.error('[HealthCheck] Failed to trim old rows:', e);
  }
}

export function startHealthCheckJob() {
  // Opt-in. Every pass hits all 5 backend services over loopback + 6
  // frontends + Redis + 2 status pages and writes a row per target - on the
  // single free-tier container that shares one small DB pool, that periodic
  // fan-out (worse when a target is slow and each check burns its full 5s
  // timeout) piles onto an already-tight box and was implicated in the
  // repeated hangs/restarts. Off unless PLATFORM_HEALTH_CHECK_ENABLED=true,
  // so the admin Platform Status grid is only populated when someone actually
  // wants it and can afford the load.
  if (process.env.PLATFORM_HEALTH_CHECK_ENABLED !== 'true') {
    console.log('[Scheduling Service] Platform health-check job DISABLED (set PLATFORM_HEALTH_CHECK_ENABLED=true to enable status tracking).');
    return;
  }

  console.log('[Scheduling Service] Starting platform health-check job (every 5 minutes, setInterval)...');

  setInterval(() => {
    runHealthChecks().catch((e) => console.error('[HealthCheck] Unhandled run error:', e));
  }, INTERVAL_MS);
}
