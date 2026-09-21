import { db } from '../../shared/db';
import { classes, teacherPayments } from '../../shared/schema';
import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { collectSlotTeacherIds } from './preferenceControllers';

// Shared by teacherPaymentControllers.ts (eligibility list + request
// endpoints) and cron/teacherPaymentReminderJob.ts, so the "who's owed
// what, for which month" logic lives in exactly one place instead of being
// copy-pasted a third time. Cohort batches run indefinitely (no bundleId,
// no natural "finished" state) - a teacher is paid per elapsed calendar
// month per batch they actually taught, not once ever per batch.

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MAX_PERIODS_PER_BATCH = 240; // 20 years - safety cap, not a real limit

export type BatchForPayout = {
  id: string;
  teacherId: string;
  availability: string | null;
  startDate: Date | null;
  createdAt: Date;
  endDate: Date | null;
};

export type EligiblePeriod = {
  period: string; // "YYYY-MM"
  periodStart: Date;
  periodEnd: Date;
  classesCompleted: number;
  eligible: boolean;
  existing: { id: string; status: string; requestedAmount: number; requestedAt: Date } | null;
};

/** Every teacher who taught any slot of this batch - the primary teacher plus anyone assigned to a per-subject slot in `availability`. */
export function resolveEffectiveTeacherIds(batch: BatchForPayout): string[] {
  let parsed: Record<string, any> = {};
  try { parsed = JSON.parse(batch.availability || '{}'); } catch { parsed = {}; }
  return Array.from(new Set([batch.teacherId, ...collectSlotTeacherIds(parsed)]));
}

function istCalendarMonth(d: Date): { year: number; month: number } {
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return { year: ist.getUTCFullYear(), month: ist.getUTCMonth() };
}

function periodBounds(year: number, month: number): { period: string; periodStart: Date; periodEnd: Date } {
  // month may be outside 0-11 here (callers increment freely) - Date.UTC
  // normalizes the year/month overflow for us.
  const periodStart = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0) - IST_OFFSET_MS);
  const periodEnd = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999) - IST_OFFSET_MS);
  const normalized = new Date(Date.UTC(year, month, 1));
  const period = `${normalized.getUTCFullYear()}-${String(normalized.getUTCMonth() + 1).padStart(2, '0')}`;
  return { period, periodStart, periodEnd };
}

/**
 * Every fully-elapsed calendar month (IST) from this batch's start through
 * now, capped at the batch's endDate if it has one, for one specific
 * teacher - with classesCompleted/eligibility already resolved.
 */
export async function enumerateEligiblePeriods(batch: BatchForPayout, teacherId: string): Promise<EligiblePeriod[]> {
  const anchor = batch.startDate || batch.createdAt;
  const { year: startYear, month: startMonth } = istCalendarMonth(anchor);
  const now = new Date();

  const results: EligiblePeriod[] = [];
  let year = startYear;
  let month = startMonth;

  for (let i = 0; i < MAX_PERIODS_PER_BATCH; i++) {
    const bounds = periodBounds(year, month);
    if (batch.endDate && bounds.periodStart > batch.endDate) break; // this month starts after the batch ended
    const next = periodBounds(year, month + 1);
    if (now < next.periodStart) break; // current month hasn't fully elapsed yet

    const [{ count: classesCompleted }] = await db.select({ count: sql<number>`count(*)::int` }).from(classes)
      .where(and(
        eq(classes.batchId, batch.id),
        eq(classes.teacherId, teacherId),
        eq(classes.status, 'COMPLETED'),
        gte(classes.scheduledFor, bounds.periodStart),
        lte(classes.scheduledFor, bounds.periodEnd),
      ));

    if (classesCompleted > 0) {
      const existingRows = await db.select({
        id: teacherPayments.id, status: teacherPayments.status,
        requestedAmount: teacherPayments.requestedAmount, requestedAt: teacherPayments.requestedAt,
      }).from(teacherPayments)
        .where(and(
          eq(teacherPayments.batchId, batch.id),
          eq(teacherPayments.teacherId, teacherId),
          eq(teacherPayments.period, bounds.period),
        )).limit(1);
      const existing = existingRows[0] || null;
      const eligible = !existing || existing.status === 'rejected' || existing.status === 'failed';
      results.push({ ...bounds, classesCompleted, existing, eligible });
    }

    month += 1;
  }

  return results;
}

/** The single most recent eligible-but-unrequested period for a (batch, teacher) pair, if any - used by the daily reminder cron. */
export async function findLatestUnrequestedPeriod(batch: BatchForPayout, teacherId: string): Promise<EligiblePeriod | null> {
  const periods = await enumerateEligiblePeriods(batch, teacherId);
  const eligible = periods.filter((p) => p.eligible);
  if (eligible.length === 0) return null;
  return eligible[eligible.length - 1];
}
