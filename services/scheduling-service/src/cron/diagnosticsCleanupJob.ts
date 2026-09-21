import cron from 'node-cron';
import { sql, lt } from 'drizzle-orm';
import { db } from '../../../shared/db';
import { clientDiagnostics, recordingIncidents } from '../../../shared/schema';

// Trims diagnostic/log-only tables that have no other retention mechanism.
// service_health_checks already self-trims to 168h on every 5-min health-check
// pass (see healthCheckJob.ts) so it's deliberately not repeated here.
const RETENTION_DAYS = 7;

export function startDiagnosticsCleanupJob() {
  console.log('[Scheduling Service] Starting diagnostics cleanup cron (weekly, Sunday 03:30 server time)...');

  cron.schedule('30 3 * * 0', async () => {
    const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);

    try {
      await db.delete(clientDiagnostics).where(lt(clientDiagnostics.createdAt, cutoff));
      console.log(`[Diagnostics Cleanup] client_diagnostics: purged rows older than ${RETENTION_DAYS}d.`);
    } catch (e) {
      console.error('[Diagnostics Cleanup] Failed to purge client_diagnostics:', e);
    }

    try {
      await db.delete(recordingIncidents).where(lt(recordingIncidents.createdAt, cutoff));
      console.log(`[Diagnostics Cleanup] recording_incidents: purged rows older than ${RETENTION_DAYS}d.`);
    } catch (e) {
      console.error('[Diagnostics Cleanup] Failed to purge recording_incidents:', e);
    }

    try {
      // auth.audit_log_entries belongs to the self-hosted GoTrue auth service,
      // not our Drizzle schema (schema.ts has no model for it) - raw SQL against
      // its actual table is the only way to reach it from here.
      await db.execute(sql`DELETE FROM auth.audit_log_entries WHERE created_at < ${cutoff.toISOString()}::timestamptz`);
      console.log(`[Diagnostics Cleanup] auth.audit_log_entries: purged rows older than ${RETENTION_DAYS}d.`);
    } catch (e) {
      console.error('[Diagnostics Cleanup] Failed to purge auth.audit_log_entries:', e);
    }
  });
}
