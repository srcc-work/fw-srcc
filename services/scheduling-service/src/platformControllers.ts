import { db } from '../../shared/db';
import { platformSettings, serviceHealthChecks, prelaunchSignups } from '../../shared/schema';
import { eq, desc, gte } from 'drizzle-orm';
import { requireAdmin } from './bundleControllers';
import { getCache, setCache, delCache } from '../../shared/redis';
import { enforceRateLimit, clientIp } from '../../shared/rateLimiter';
import { verifyTurnstileToken } from '../../shared/turnstile';
import { sendEmail } from '../../shared/email/sendEmail';
import { createAuditLog } from '../../shared/notificationHelper';
import { MONITOR_TARGETS } from './platformMonitorTargets';

const STATUS_CACHE_KEY = 'platform:status';
const STATUS_CACHE_TTL = 30; // seconds

interface PlatformStatusShape {
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  prelaunchMode: boolean;
  prelaunchUrl: string | null;
  // Independent apps-only flags — see schema.ts's comment on platformSettings.
  appsMaintenanceMode: boolean;
  appsMaintenanceMessage: string | null;
  appsPrelaunchMode: boolean;
}

const EMPTY_STATUS: PlatformStatusShape = {
  maintenanceMode: false, maintenanceMessage: null, prelaunchMode: false, prelaunchUrl: null,
  appsMaintenanceMode: false, appsMaintenanceMessage: null, appsPrelaunchMode: false,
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
    prelaunchMode: r.prelaunchMode,
    prelaunchUrl: r.prelaunchUrl,
    appsMaintenanceMode: r.appsMaintenanceMode,
    appsMaintenanceMessage: r.appsMaintenanceMessage,
    appsPrelaunchMode: r.appsPrelaunchMode,
  };
}

// Public, unauthenticated — every frontend's MaintenanceGate calls this on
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
    // Fail open — a broken status check must never itself take the platform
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
    if (body.prelaunchMode !== undefined) values.prelaunchMode = !!body.prelaunchMode;
    if (body.prelaunchUrl !== undefined) values.prelaunchUrl = body.prelaunchUrl ? String(body.prelaunchUrl) : null;
    if (body.appsMaintenanceMode !== undefined) values.appsMaintenanceMode = !!body.appsMaintenanceMode;
    if (body.appsMaintenanceMessage !== undefined) values.appsMaintenanceMessage = body.appsMaintenanceMessage ? String(body.appsMaintenanceMessage) : null;
    if (body.appsPrelaunchMode !== undefined) values.appsPrelaunchMode = !!body.appsPrelaunchMode;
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
      if (values.prelaunchMode !== undefined) {
        await createAuditLog('PRELAUNCH_MODE_TOGGLED', `Pre-launch mode turned ${values.prelaunchMode ? 'ON' : 'OFF'}.`, admin.id, { prelaunchMode: values.prelaunchMode });
      }
      if (values.appsMaintenanceMode !== undefined) {
        await createAuditLog('MAINTENANCE_MODE_TOGGLED', `Apps maintenance mode turned ${values.appsMaintenanceMode ? 'ON' : 'OFF'}.`, admin.id, { appsMaintenanceMode: values.appsMaintenanceMode });
      }
      if (values.appsPrelaunchMode !== undefined) {
        await createAuditLog('PRELAUNCH_MODE_TOGGLED', `Apps pre-launch mode turned ${values.appsPrelaunchMode ? 'ON' : 'OFF'}.`, admin.id, { appsPrelaunchMode: values.appsPrelaunchMode });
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

// Fixed target list for the uptime cron and this admin readout — see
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
    // checkedAt DESC), capped at 2 per target — that's all the "latest" status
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
      // down — an occasional spurious single-check blip (a duplicate cron
      // write hitting a loopback target during a brief resource contention
      // window, still unresolved at the scheduling level — see the note in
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

export async function getPrelaunchSignupsAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(prelaunchSignups).orderBy(desc(prelaunchSignups.createdAt));
    return { success: true, signups: rows, total: rows.length, notNotified: rows.filter((r) => !r.notifiedAt).length };
  } catch (err: any) {
    console.error('getPrelaunchSignupsAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

// Public, unauthenticated — submitted from the separate frontends/prelaunch site.
export async function joinPrelaunchWaitlist({ body, headers, set }: any) {
  try {
    const email = String(body?.email || '').trim().toLowerCase();
    const parentName = String(body?.parentName || '').trim();
    const studentName = String(body?.studentName || '').trim();
    const studentClass = String(body?.studentClass || '').trim();
    const phone = String(body?.phone || '').trim();
    const city = String(body?.city || '').trim();
    const board = String(body?.board || '').trim();
    const captchaToken = body?.captchaToken;

    if (!email || !EMAIL_REGEX.test(email)) {
      set.status = 400;
      return { success: false, error: 'A valid email is required.' };
    }
    if (!parentName || !studentName || !studentClass || !phone || !city || !board) {
      set.status = 400;
      return { success: false, error: 'All fields are required.' };
    }

    const ip = clientIp(headers);
    const rl = await enforceRateLimit({ set, ip, routeKey: 'prelaunch-waitlist', limit: 5, windowSeconds: 600, extraKey: email });
    if (rl.blocked) return rl.response;

    const captcha = await verifyTurnstileToken(captchaToken, ip);
    if (!captcha.success) {
      set.status = 400;
      return { success: false, error: captcha.error || 'Captcha verification failed.' };
    }

    const existing = await db.select({ id: prelaunchSignups.id }).from(prelaunchSignups).where(eq(prelaunchSignups.email, email)).limit(1);
    if (existing.length > 0) {
      return { success: true, alreadyJoined: true, message: "You're already on the list!" };
    }

    await db.insert(prelaunchSignups).values({ email, parentName, studentName, studentClass, phone, city, board }).onConflictDoNothing();

    // Fire the confirmation (to the parent) + a lead notification (to ops) —
    // best-effort: a mail failure must never fail the signup itself. sendEmail
    // wraps the body in the branded HTML shell (logo + sender label) itself.
    const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL || process.env.GMAIL_SENDER_EMAIL;
    const userBody =
      `Hi ${parentName},\n\n` +
      `Thanks for signing up ${studentName} for early access to Flextudy!\n\n` +
      `You're officially on our waitlist for live, personal 1:1 tutoring — and you'll be among the very first to know the moment early access opens.\n\n` +
      `What happens next:\n` +
      `• We'll email you as soon as spots open up in your city.\n` +
      `• Waitlist members get founding-member perks and priority invites.\n\n` +
      `No action needed for now — just keep an eye on your inbox.\n\n` +
      `Warmly,\nThe Flextudy Team`;
    const adminBody =
      `A new parent just joined the pre-launch waitlist.\n\n` +
      `Parent:  ${parentName}\n` +
      `Student: ${studentName}\n` +
      `Class:   ${studentClass}\n` +
      `Board:   ${board}\n` +
      `City:    ${city}\n` +
      `Phone:   ${phone}\n` +
      `Email:   ${email}`;
    Promise.allSettled([
      sendEmail({ to: email, subject: "You're on the Flextudy waitlist 🎉", body: userBody, fromName: 'Flextudy Waitlist' }),
      adminEmail
        ? sendEmail({ to: adminEmail, subject: `New waitlist signup — ${studentName} (${studentClass})`, body: adminBody, fromName: 'Flextudy Waitlist' })
        : Promise.resolve(),
    ]).catch((e) => console.error('[Waitlist] email dispatch error:', e));

    return { success: true, alreadyJoined: false, message: "You're on the list!" };
  } catch (err: any) {
    console.error('joinPrelaunchWaitlist Error:', err);
    set.status = 500;
    return { success: false, error: err.message };
  }
}

const DEFAULT_NOTIFY_SUBJECT = "Flextudy is live!";
function defaultNotifyBody(name: string | null): string {
  return `Hi${name ? ` ${name}` : ''},\n\nFlextudy is officially live! Thanks for joining our early waitlist — head over to flextudy.in to book your first free demo class.\n\nSee you there,\nThe Flextudy Team`;
}

// `{name}` is the only substitution -- kept intentionally simple since this
// is a plain textarea, not a template engine.
function renderMessage(template: string, name: string | null): string {
  return template.replace(/\{name\}/g, name || 'there');
}

// Bulk send used to only pick up rows with notifiedAt IS NULL -- fine when
// this only ever sent the one fixed "we're live" email once per person, but
// the admin composes a fresh message every time now (a real broadcast tool,
// not a one-shot launch announcement), so it sends to everyone in the list
// and re-stamps notifiedAt on each send, same as the per-row endpoint
// already did.
export async function notifyPrelaunchSignupsAdmin({ body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const subject = body?.subject || DEFAULT_NOTIFY_SUBJECT;
    const messageTemplate = body?.message || null;
    const rows = await db.select().from(prelaunchSignups);

    let sent = 0;
    for (const row of rows) {
      try {
        // sendEmail is currently a logged no-op stub (no SMTP/provider configured
        // yet) — this fires the real call site so swapping in a provider later
        // needs zero changes here, but for now this is exactly the "nominal
        // action for testing only" the feature asked for.
        const emailBody = messageTemplate ? renderMessage(messageTemplate, row.parentName) : defaultNotifyBody(row.parentName);
        await sendEmail({ to: row.email, subject, body: emailBody, fromName: 'Flextudy Waitlist' });
        await db.update(prelaunchSignups).set({ notifiedAt: new Date() }).where(eq(prelaunchSignups.id, row.id));
        sent += 1;
      } catch (e) {
        console.error(`[NotifyPrelaunch] Failed for ${row.email}:`, e);
      }
    }

    try {
      await createAuditLog('PRELAUNCH_USERS_NOTIFIED', `Notified ${sent} pre-launch waitlist signup(s).`, admin.id, { count: sent, subject, custom: !!messageTemplate });
    } catch (e) {
      console.warn('[AuditLog] Failed to log prelaunch notify:', e);
    }

    return { success: true, notified: sent };
  } catch (err: any) {
    console.error('notifyPrelaunchSignupsAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Per-row "Notify" button on the admin table — no notifiedAt guard, so an
// admin can deliberately re-send to one person as many times as they want
// (e.g. they said the first email never arrived, or just needs a follow-up).
export async function notifyOnePrelaunchSignupAdmin({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(prelaunchSignups).where(eq(prelaunchSignups.id, params.id)).limit(1);
    if (rows.length === 0) {
      set.status = 404;
      return { success: false, error: 'Signup not found.' };
    }
    const row = rows[0];
    const subject = body?.subject || DEFAULT_NOTIFY_SUBJECT;
    const emailBody = body?.message ? renderMessage(body.message, row.parentName) : defaultNotifyBody(row.parentName);

    await sendEmail({ to: row.email, subject, body: emailBody, fromName: 'Flextudy Waitlist' });
    const [updated] = await db.update(prelaunchSignups)
      .set({ notifiedAt: new Date() })
      .where(eq(prelaunchSignups.id, row.id))
      .returning();

    return { success: true, notifiedAt: updated.notifiedAt };
  } catch (err: any) {
    console.error('notifyOnePrelaunchSignupAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
