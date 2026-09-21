import { db } from '../../shared/db';
import { platformSettings, serviceHealthChecks } from '../../shared/schema';
import { eq, desc, gte } from 'drizzle-orm';
import { requireAdmin } from './authHelpers';
import { getCache, setCache, delCache } from '../../shared/redis';
import { createAuditLog } from '../../shared/notificationHelper';
import { MONITOR_TARGETS } from './platformMonitorTargets';

const STATUS_CACHE_KEY = 'platform:status';
const STATUS_CACHE_TTL = 30; // seconds

interface PlatformStatusShape {
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
}

const EMPTY_STATUS: PlatformStatusShape = {
  maintenanceMode: false, maintenanceMessage: null,
};

async function readSettingsRow(): Promise<PlatformStatusShape> {
  const rows = await db.select().from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
  if (rows.length === 0) {
    await db.insert(platformSettings).values({ id: 'default' }).onConflictDoNothing();
    return EMPTY_STATUS;
  }
  const r = rows[0];
  return {
    maintenanceMode: r.maintenanceMode,
    maintenanceMessage: r.maintenanceMessage,
  };
}

// Public, unauthenticated - every frontend's MaintenanceGate calls this on
// every page load, so it's Redis-cached rather than hitting the DB each time.
export async function getPlatformStatus({ set }: any) {
  try {
    const cached = await getCache<PlatformStatusShape>(STATUS_CACHE_KEY);
    if (cached) return { success: true, ...cached };

    const status = await readSettingsRow();
    await setCache(STATUS_CACHE_KEY, status, STATUS_CACHE_TTL);
    return { success: true, ...status };
  } catch (err: any) {
    console.error('getPlatformStatus Error:', err);
    // Fail open - a broken status check must never itself take the platform
    // down. Frontends also fail open on a non-200/network error independently.
    set.status = 200;
    return { success: true, ...EMPTY_STATUS };
  }
}

export async function getPlatformSettingsAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
    if (rows.length === 0) {
      await db.insert(platformSettings).values({ id: 'default' }).onConflictDoNothing();
      return { success: true, settings: await readSettingsRow() };
    }
    return { success: true, settings: rows[0] };
  } catch (err: any) {
    console.error('getPlatformSettingsAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function updatePlatformSettingsAdmin({ body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const values: Record<string, any> = {};

    if (body.maintenanceMode !== undefined) values.maintenanceMode = !!body.maintenanceMode;
    if (body.maintenanceMessage !== undefined) values.maintenanceMessage = body.maintenanceMessage ? String(body.maintenanceMessage) : null;
    if (body.teacherPaymentDefaultRate !== undefined) {
      const rate = Number(body.teacherPaymentDefaultRate);
      if (!Number.isFinite(rate) || rate < 0) {
        set.status = 400;
        return { success: false, error: 'teacherPaymentDefaultRate must be a non-negative number.' };
      }
      values.teacherPaymentDefaultRate = Math.round(rate);
    }

    if (Object.keys(values).length === 0) {
      set.status = 400;
      return { success: false, error: 'No valid settings provided.' };
    }
    values.updatedAt = new Date();
    values.updatedBy = admin.id;

    await db.insert(platformSettings).values({ id: 'default', ...values }).onConflictDoUpdate({
      target: platformSettings.id,
      set: values,
    });
    await delCache(STATUS_CACHE_KEY);

    try {
      if (values.maintenanceMode !== undefined) {
        await createAuditLog('MAINTENANCE_MODE_TOGGLED', `Maintenance mode turned ${values.maintenanceMode ? 'ON' : 'OFF'}.`, admin.id, { maintenanceMode: values.maintenanceMode });
      }
    } catch (e) {
      console.warn('[AuditLog] Failed to log platform settings change:', e);
    }

    const settings = await readSettingsRow();
    return { success: true, settings };
  } catch (err: any) {
    console.error('updatePlatformSettingsAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Fixed target list for the uptime cron and this admin readout - see
// cron/healthCheckJob.ts for where these are actually pinged. Target list
// (names, types, descriptions) lives in platformMonitorTargets.ts, shared
// with the cron so the two can never drift apart on what's being monitored.
export async function getServiceHealthAdmin({ query, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const hoursBack = Math.min(Math.max(Number(query?.hours) || 24, 1), 168);
    const since = new Date(Date.now() - hoursBack * 60 * 60 * 1000);

    const rows = await db.select().from(serviceHealthChecks)
      .where(gte(serviceHealthChecks.checkedAt, since))
      .orderBy(desc(serviceHealthChecks.checkedAt));

    // Rows for the same target, most-recent first (query is already ORDER BY
    // checkedAt DESC), capped at 2 per target - that's all the "latest" status
    // computation below needs.
    const recentByTarget = new Map<string, typeof rows>();
    for (const r of rows) {
      const list = recentByTarget.get(r.serviceName) ?? [];
      if (list.length < 2) {
        list.push(r);
        recentByTarget.set(r.serviceName, list);
      }
    }

    const latest = MONITOR_TARGETS.map((t) => {
      const [mostRecent, prior] = recentByTarget.get(t.name) ?? [];
      // Require two consecutive 'down' checks before reporting a target as
      // down - an occasional spurious single-check blip (a duplicate cron
      // write hitting a loopback target during a brief resource contention
      // window, still unresolved at the scheduling level - see the note in
      // cron/healthCheckJob.ts) shouldn't flip the whole grid red on its own.
      // A genuine outage still surfaces within one extra ~5-minute check.
      let status: string = mostRecent?.status ?? 'unknown';
      if (status === 'down' && prior?.status === 'up') status = 'up';
      return {
        serviceName: t.name,
        type: t.type,
        description: t.description,
        status,
        responseTimeMs: mostRecent?.responseTimeMs ?? null,
        checkedAt: mostRecent?.checkedAt ?? null,
      };
    });

    // Oldest-first for the graphs, grouped per target so the admin UI can
    // render one small chart per service instead of one blended line.
    const timeSeriesByTarget: Record<string, { status: string; responseTimeMs: number | null; checkedAt: Date }[]> = {};
    for (const t of MONITOR_TARGETS) timeSeriesByTarget[t.name] = [];
    for (const r of [...rows].reverse()) {
      if (!timeSeriesByTarget[r.serviceName]) timeSeriesByTarget[r.serviceName] = [];
      timeSeriesByTarget[r.serviceName].push({ status: r.status, responseTimeMs: r.responseTimeMs, checkedAt: r.checkedAt });
    }

    return { success: true, latest, timeSeriesByTarget };
  } catch (err: any) {
    console.error('getServiceHealthAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
