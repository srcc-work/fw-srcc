import { getCache, setCache } from './redis';
import { db } from './db';
import { platformSettings } from './schema';
import { eq } from 'drizzle-orm';
import { verifyToken } from './authMiddleware';

const STATUS_CACHE_KEY = 'platform:status';
// Same key/TTL/shape platformControllers.ts's getPlatformStatus uses — kept in sync
// deliberately (both cache the full row, not just maintenanceMode) so that whichever
// of the two populates the key first doesn't clobber fields the other reads.
const STATUS_CACHE_TTL = 30; // seconds

async function isMaintenanceModeOn(): Promise<boolean> {
  try {
    const cached = await getCache<{ maintenanceMode?: boolean }>(STATUS_CACHE_KEY);
    if (cached) return !!cached.maintenanceMode;
  } catch {
    // Fall through to a direct DB read below.
  }
  try {
    const rows = await db.select().from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
    const r = rows[0];
    const status = {
      maintenanceMode: !!r?.maintenanceMode,
      maintenanceMessage: r?.maintenanceMessage ?? null,
      prelaunchMode: !!r?.prelaunchMode,
      prelaunchUrl: r?.prelaunchUrl ?? null,
    };
    // This guard runs on every non-exempt request across every service — without
    // writing the cache back here, a cold/expired cache entry meant every single
    // request in that window (not just one) paid its own DB round trip, since only
    // the frontend's own getPlatformStatus poll (once per page load) ever refilled it.
    try {
      await setCache(STATUS_CACHE_KEY, status, STATUS_CACHE_TTL);
    } catch {
      // Fine to skip — just means the next request repeats this DB read.
    }
    return status.maintenanceMode;
  } catch {
    return false; // Fail open — a broken check must never itself take the platform down.
  }
}

// Blocks non-admin requests with 503 while platformSettings.maintenanceMode is on,
// so maintenance mode can't be bypassed by hitting the API directly instead of the
// gated frontend. Mirrors MaintenanceGate.tsx's fail-open philosophy: any error in
// here lets the request through rather than risking a false platform-wide outage
// from a bug in this check itself.
//
// Not installed on auth-service or recording-service at all (see each service's
// index.ts) — login must always work (same reasoning as auth's frontend being
// exempt from the client-side gate), and recording-service's routes are internal
// service-to-service / already-in-progress-classroom plumbing, not something a
// "site is under maintenance" banner is meant to interrupt.
export function createMaintenanceGuard(exemptPrefixes: string[]) {
  return async ({ request, headers, set }: any) => {
    try {
      const url = new URL(request.url);
      if (exemptPrefixes.some((p) => url.pathname.startsWith(p))) return;

      if (!(await isMaintenanceModeOn())) return;

      const authHeader = headers['authorization'];
      if (authHeader) {
        try {
          const user = await verifyToken(authHeader, headers['origin']);
          if (user.roles.includes('ADMIN')) return;
        } catch {
          // Invalid or non-admin session — fall through to the block below.
        }
      }

      set.status = 503;
      return { success: false, error: 'Platform is currently under maintenance. Please try again shortly.' };
    } catch (err) {
      console.error('[MaintenanceGuard] Failed, failing open:', err);
      return;
    }
  };
}
