import { db } from '../../shared/db';
import {
  batches, classes, users, teachers, platformSettings, teacherPayoutDetails,
  teacherPayProfiles, payrollRuns, payslips, payslipLineItems, feeInstallments, feePlans, referrals, teacherLeaves, classAdjustments,
  academicSessions, type PayslipClassBreakdownEntry,
} from '../../shared/schema';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { addDays, daysBetween, istDate, istInstant, todayIST } from './http';
import { verifyToken } from '../../shared/authMiddleware';
import { requireAdmin } from './authHelpers';
import { createNotification, createAuditLog } from '../../shared/notificationHelper';
import { payslipFinalizedMessage, payslipPaidMessage } from '../../shared/email/templates/teacherPaymentNotifications';
import { invalidateCachePattern } from '../../shared/redis';
import { signRecordingUrl } from '../../shared/storageUrl';
import { currentPeriod, periodBoundsFromString, runLabel } from './payrollPeriod';

// Payroll: admin generates a monthly run, edits per-teacher line items while
// it's DRAFT, finalizes (freezes the numbers, notifies teachers), then marks
// each payslip PAID with a bank/UPI txn id + proof screenshot. Payouts are
// manual - see the "Payroll" block in shared/schema.ts for the full model.

type DbLike = Pick<typeof db, 'select' | 'selectDistinct' | 'insert' | 'update' | 'delete'>;
type PayType = 'SALARIED' | 'PER_CLASS' | 'PERCENTAGE' | 'SESSION';
type LineType = 'BONUS' | 'INCENTIVE' | 'DEDUCTION';

const isFixed = (t: PayType) => t === 'SALARIED' || t === 'SESSION';
/** Session-paid teachers belong only in a session run, everyone else only in month runs. Without this someone could be paid twice. */
const belongs = (t: PayType, run: { sessionId?: string | null }) => (t === 'SESSION') === !!run.sessionId;
const sessionBounds = (s: { startDate: string; endDate: string }) => ({ periodStart: istInstant(s.startDate), periodEnd: new Date(istInstant(addDays(s.endDate, 1)).getTime() - 1) });

const MAX_AMOUNT = 10_000_000;
const LINE_TYPES: LineType[] = ['BONUS', 'INCENTIVE', 'DEDUCTION'];

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function fail(set: any, err: any, tag: string) {
  if (err instanceof HttpError) { set.status = err.status; return { success: false, error: err.message }; }
  if (err?.forbidden) { set.status = 403; return { success: false, error: err.message }; }
  if (typeof err?.message === 'string' && err.message.startsWith('Unauthorized')) { set.status = 401; return { success: false, error: err.message }; }
  console.error(`${tag} Error:`, err);
  set.status = 500;
  return { success: false, error: err?.message || 'Something went wrong.' };
}

async function requireTeacher(headers: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user.roles.includes('TEACHER')) {
    const err: any = new Error('Forbidden: teachers only.');
    err.forbidden = true;
    throw err;
  }
  return user;
}

async function getDefaultRate(): Promise<number> {
  const rows = await db.select({ rate: platformSettings.teacherPaymentDefaultRate }).from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
  return rows[0]?.rate ?? 3000;
}

function parseAmount(raw: unknown, field: string, { allowZero = false } = {}): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || (allowZero ? n < 0 : n <= 0) || n > MAX_AMOUNT) {
    throw new HttpError(400, `${field} must be ${allowZero ? 'a non-negative' : 'a positive'} amount up to ₹${MAX_AMOUNT.toLocaleString('en-IN')}.`);
  }
  return Math.round(n);
}

async function loadProfile(teacherId: string): Promise<{ payType: PayType; baseSalary: number; sharePercent: number }> {
  const rows = await db.select().from(teacherPayProfiles).where(eq(teacherPayProfiles.teacherId, teacherId)).limit(1);
  return rows[0] ? { payType: rows[0].payType, baseSalary: rows[0].baseSalary, sharePercent: rows[0].sharePercent } : { payType: 'PER_CLASS', baseSalary: 0, sharePercent: 0 };
}

type Earnings = { classesCompleted: number; classBreakdown: PayslipClassBreakdownEntry[]; earningsAmount: number };

// COMPLETED classes this teacher personally taught in the period, grouped by
// batch. For PER_CLASS each batch contributes count x (batch rate ?? default
// rate). For SALARIED the breakdown is informational only (amount 0) and the
// earnings are just the fixed base.
async function computeEarnings(
  teacherId: string, periodStart: Date, periodEnd: Date,
  payType: PayType, baseSalary: number, sharePercent: number, defaultRate: number,
): Promise<Earnings> {
  const rows = await db.select({
    batchId: classes.batchId,
    batchName: batches.name,
    batchRate: batches.teacherPaymentRate,
    count: sql<number>`count(*)::int`,
  }).from(classes)
    .leftJoin(batches, eq(classes.batchId, batches.id))
    .where(and(
      eq(classes.teacherId, teacherId),
      eq(classes.status, 'COMPLETED'),
      gte(classes.scheduledFor, periodStart),
      lte(classes.scheduledFor, periodEnd),
    ))
    .groupBy(classes.batchId, batches.name, batches.teacherPaymentRate);

  const classBreakdown: PayslipClassBreakdownEntry[] = rows.map((r) => {
    const rate = r.batchRate ?? defaultRate;
    return { batchId: r.batchId, batchName: r.batchName ?? 'Unassigned batch', classes: r.count, rate, amount: payType === 'PER_CLASS' ? r.count * rate : 0 };
  });
  const classesCompleted = classBreakdown.reduce((s, b) => s + b.classes, 0);
  if (payType === 'PERCENTAGE') {
    for (const s of await sectionCollections(teacherId, periodStart, periodEnd)) {
      const amount = Math.round((s.collected * sharePercent) / 100);
      const line = classBreakdown.find((b) => b.batchId === s.batchId);
      if (line) { line.rate = sharePercent; line.amount = amount; }
      else if (amount > 0) classBreakdown.push({ batchId: s.batchId, batchName: s.batchName, classes: 0, rate: sharePercent, amount });
    }
    for (const b of classBreakdown) b.rate = sharePercent;
  }
  const earningsAmount = isFixed(payType) ? baseSalary : classBreakdown.reduce((s, b) => s + b.amount, 0);
  return { classesCompleted, classBreakdown, earningsAmount };
}

// Fees actually received in the period for every class section this teacher leads
// a batch in. Fees are billed once per section (not per subject), so a section's
// collections are matched on class + section and counted once per teacher.
async function sectionCollections(teacherId: string, periodStart: Date, periodEnd: Date) {
  const mine = await db.select({ id: batches.id, name: batches.name, cohortId: batches.cohortId, sectionName: batches.sectionName, sessionId: batches.academicSessionId })
    .from(batches).where(and(eq(batches.teacherId, teacherId), eq(batches.isDeleted, false))).orderBy(asc(batches.createdAt));
  const key = (b: { cohortId: string; sectionName: string; sessionId: string | null }) => `${b.cohortId}|${b.sectionName}|${b.sessionId}`;
  const sections = new Map<string, (typeof mine)[number]>();
  for (const b of mine) if (!sections.has(key(b))) sections.set(key(b), b);
  if (sections.size === 0) return [];
  const paid = await db.select({ cohortId: batches.cohortId, sectionName: batches.sectionName, sessionId: batches.academicSessionId, total: sql<number>`sum(${feeInstallments.amount})::int` })
    .from(feeInstallments).innerJoin(feePlans, eq(feePlans.id, feeInstallments.feePlanId)).innerJoin(batches, eq(batches.id, feePlans.batchId))
    .where(and(eq(feeInstallments.status, 'PAID'), gte(feeInstallments.paidAt, periodStart), lte(feeInstallments.paidAt, periodEnd)))
    .groupBy(batches.cohortId, batches.sectionName, batches.academicSessionId);
  return paid.flatMap((p) => { const b = sections.get(key(p)); return b ? [{ batchId: b.id, batchName: b.name, collected: p.total }] : []; });
}

type AutoLine = { type: LineType; label: string; amount: number; reason: string; sourceKey: string };

/** Lines the system works out itself: referral bonuses, unpaid-leave deductions,
 * and extra pay for classes a salaried teacher covered for someone else. (Per-class
 * teachers need no such line: the class itself moves to whoever taught it.) */
async function autoLines(tx: DbLike, p: { teacherId: string; payType: PayType; baseSalary: number; excludePayslipId?: string }, run: { periodStart: Date; periodEnd: Date }, defaultRate: number): Promise<AutoLine[]> {
  const out: AutoLine[] = [];
  const earned = await tx.select().from(referrals).where(and(eq(referrals.referrerId, p.teacherId), eq(referrals.referrerRole, 'TEACHER'), eq(referrals.rewardStatus, 'EARNED')));
  if (earned.length) {
    const claimed = new Set((await tx.select({ k: payslipLineItems.sourceKey }).from(payslipLineItems)
      .where(and(inArray(payslipLineItems.sourceKey, earned.map((r) => `referral:${r.id}`)), p.excludePayslipId ? ne(payslipLineItems.payslipId, p.excludePayslipId) : undefined))).map((r) => r.k));
    for (const r of earned) if (!claimed.has(`referral:${r.id}`)) out.push({ type: 'BONUS', label: 'Referral bonus', amount: r.rewardAmount, reason: `Referred ${r.referredName}`, sourceKey: `referral:${r.id}` });
  }
  if (!isFixed(p.payType) || p.baseSalary <= 0) return out;

  const first = istDate(run.periodStart), last = istDate(run.periodEnd);
  const daysInPeriod = daysBetween(first, last) + 1;
  const leaves = await tx.select().from(teacherLeaves).where(and(eq(teacherLeaves.teacherId, p.teacherId), eq(teacherLeaves.status, 'APPROVED'), eq(teacherLeaves.isPaid, false), lte(teacherLeaves.startDate, last), gte(teacherLeaves.endDate, first)));
  for (const l of leaves) {
    const from = l.startDate > first ? l.startDate : first, to = l.endDate < last ? l.endDate : last;
    const days = daysBetween(from, to) + 1;
    out.push({ type: 'DEDUCTION', label: 'Unpaid leave', amount: Math.round((p.baseSalary / daysInPeriod) * days), reason: `${days} day${days > 1 ? 's' : ''}, ${from} to ${to}`, sourceKey: `leave:${l.id}` });
  }

  const original = alias(classes, 'covered');
  const covered = await tx.selectDistinct({ id: original.id, rate: batches.teacherPaymentRate }).from(classAdjustments)
    .innerJoin(original, eq(original.id, classAdjustments.classId)).leftJoin(batches, eq(batches.id, original.batchId))
    .where(and(eq(classAdjustments.substituteTeacherId, p.teacherId), ne(classAdjustments.originalTeacherId, p.teacherId), eq(original.teacherId, p.teacherId), eq(original.status, 'COMPLETED'), gte(original.scheduledFor, run.periodStart), lte(original.scheduledFor, run.periodEnd)));
  const extra = covered.reduce((s, c) => s + (c.rate ?? defaultRate), 0);
  if (extra > 0) out.push({ type: 'INCENTIVE', label: 'Substitute classes', amount: extra, reason: `Covered ${covered.length} class${covered.length > 1 ? 'es' : ''} for another teacher`, sourceKey: 'substitute' });
  return out;
}

/** Rebuilds the system lines and the totals. Admin-entered lines are untouched. */
async function syncAutoLines(tx: DbLike, payslipId: string, run: { periodStart: Date; periodEnd: Date }, defaultRate: number) {
  const [p] = await tx.select().from(payslips).where(eq(payslips.id, payslipId)).limit(1);
  if (!p) return;
  await tx.delete(payslipLineItems).where(and(eq(payslipLineItems.payslipId, p.id), isNotNull(payslipLineItems.sourceKey)));
  const lines = await autoLines(tx, { ...p, excludePayslipId: p.id }, run, defaultRate);
  if (lines.length) await tx.insert(payslipLineItems).values(lines.map((l) => ({ payslipId: p.id, ...l })));
  await applyTotals(tx, p.id);
}

// Re-sums a payslip's line items into bonus/incentive/deduction totals, then
// gross/net. Always run inside the same transaction as the line mutation so
// a payslip's totals can never disagree with its lines.
async function applyTotals(tx: DbLike, payslipId: string): Promise<void> {
  const [p] = await tx.select().from(payslips).where(eq(payslips.id, payslipId)).limit(1);
  if (!p) return;
  const lines = await tx.select().from(payslipLineItems).where(eq(payslipLineItems.payslipId, payslipId));
  const sum = (t: LineType) => lines.filter((l) => l.type === t).reduce((s, l) => s + l.amount, 0);
  const bonusTotal = sum('BONUS');
  const incentiveTotal = sum('INCENTIVE');
  const deductionTotal = sum('DEDUCTION');
  const grossAmount = p.earningsAmount + bonusTotal + incentiveTotal;
  await tx.update(payslips).set({ bonusTotal, incentiveTotal, deductionTotal, grossAmount, netAmount: grossAmount - deductionTotal }).where(eq(payslips.id, payslipId));
}

async function loadRun(runId: string) {
  const rows = await db.select().from(payrollRuns).where(eq(payrollRuns.id, runId)).limit(1);
  if (!rows[0]) throw new HttpError(404, 'Payroll run not found.');
  return rows[0];
}

async function loadPayslipWithRun(payslipId: string) {
  const rows = await db.select({ payslip: payslips, run: payrollRuns }).from(payslips)
    .innerJoin(payrollRuns, eq(payslips.runId, payrollRuns.id))
    .where(eq(payslips.id, payslipId)).limit(1);
  if (!rows[0]) throw new HttpError(404, 'Payslip not found.');
  return rows[0];
}

async function serializePayslips(rows: { payslip: typeof payslips.$inferSelect; teacherName: string | null; teacherEmail: string | null }[]) {
  const ids = rows.map((r) => r.payslip.id);
  const lines = ids.length
    ? await db.select().from(payslipLineItems).where(inArray(payslipLineItems.payslipId, ids)).orderBy(asc(payslipLineItems.createdAt))
    : [];
  return Promise.all(rows.map(async (r) => ({
    ...r.payslip,
    teacherName: r.teacherName,
    teacherEmail: r.teacherEmail,
    proofUrl: await signRecordingUrl(r.payslip.proofUrl),
    lines: lines.filter((l) => l.payslipId === r.payslip.id),
  })));
}

// ── Admin: pay profiles ─────────────────────────────────────────────────

export async function getPayProfilesAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const [rows, profiles, payoutRows, defaultRate] = await Promise.all([
      db.select({ id: teachers.id, fullName: users.fullName, email: users.email }).from(teachers)
        .innerJoin(users, eq(teachers.id, users.id)).where(isNull(users.deletedAt)).orderBy(asc(users.fullName)),
      db.select().from(teacherPayProfiles),
      db.select({ teacherId: teacherPayoutDetails.teacherId }).from(teacherPayoutDetails),
      getDefaultRate(),
    ]);
    const profileMap = new Map(profiles.map((p) => [p.teacherId, p]));
    const hasPayout = new Set(payoutRows.map((p) => p.teacherId));
    return {
      success: true,
      defaultRate,
      teachers: rows.map((t) => ({
        teacherId: t.id,
        fullName: t.fullName,
        email: t.email,
        payType: profileMap.get(t.id)?.payType ?? 'PER_CLASS',
        baseSalary: profileMap.get(t.id)?.baseSalary ?? 0,
        sharePercent: profileMap.get(t.id)?.sharePercent ?? 0,
        hasPayoutDetails: hasPayout.has(t.id),
      })),
    };
  } catch (err: any) { return fail(set, err, 'getPayProfilesAdmin'); }
}

export async function setPayProfileAdmin({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const payType = body?.payType as PayType;
    if (!['SALARIED', 'PER_CLASS', 'PERCENTAGE', 'SESSION'].includes(payType)) throw new HttpError(400, 'Choose a pay model.');
    const sharePercent = payType === 'PERCENTAGE' ? Number(body?.sharePercent) : 0;
    if (payType === 'PERCENTAGE' && (!Number.isInteger(sharePercent) || sharePercent < 1 || sharePercent > 100)) throw new HttpError(400, 'Share must be a whole number from 1 to 100.');
    const baseSalary = isFixed(payType) ? parseAmount(body?.baseSalary, payType === 'SESSION' ? 'The session amount' : 'The monthly salary') : 0;

    const teacherRows = await db.select({ id: teachers.id }).from(teachers).where(eq(teachers.id, params.teacherId)).limit(1);
    if (!teacherRows[0]) throw new HttpError(404, 'Teacher not found.');

    const values = { payType, baseSalary, sharePercent, updatedAt: new Date(), updatedBy: admin.id };
    await db.insert(teacherPayProfiles).values({ teacherId: params.teacherId, ...values })
      .onConflictDoUpdate({ target: teacherPayProfiles.teacherId, set: values });
    return { success: true, payType, baseSalary, sharePercent };
  } catch (err: any) { return fail(set, err, 'setPayProfileAdmin'); }
}

// ── Admin: runs ─────────────────────────────────────────────────────────

export async function listPayrollRunsAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const runs = await db.select().from(payrollRuns).orderBy(desc(payrollRuns.periodStart));
    const agg = runs.length
      ? await db.select({
          runId: payslips.runId,
          teacherCount: sql<number>`count(*)::int`,
          totalNet: sql<number>`coalesce(sum(${payslips.netAmount}), 0)::int`,
          paidCount: sql<number>`count(*) filter (where ${payslips.status} = 'PAID')::int`,
          paidNet: sql<number>`coalesce(sum(${payslips.netAmount}) filter (where ${payslips.status} = 'PAID'), 0)::int`,
        }).from(payslips).groupBy(payslips.runId)
      : [];
    const aggMap = new Map(agg.map((a) => [a.runId, a]));
    return {
      success: true,
      currentPeriod: currentPeriod(),
      runs: runs.map((r) => ({
        ...r,
        periodLabel: runLabel(r),
        teacherCount: aggMap.get(r.id)?.teacherCount ?? 0,
        totalNet: aggMap.get(r.id)?.totalNet ?? 0,
        paidCount: aggMap.get(r.id)?.paidCount ?? 0,
        paidNet: aggMap.get(r.id)?.paidNet ?? 0,
      })),
    };
  } catch (err: any) { return fail(set, err, 'listPayrollRunsAdmin'); }
}

async function buildPayslipsForRun(
  tx: DbLike, run: { id: string; periodStart: Date; periodEnd: Date; sessionId: string | null }, skipTeacherIds: Set<string>,
): Promise<number> {
  const defaultRate = await getDefaultRate();
  const [teacherRows, profiles] = await Promise.all([
    db.select({ id: teachers.id }).from(teachers).innerJoin(users, eq(teachers.id, users.id)).where(isNull(users.deletedAt)),
    db.select().from(teacherPayProfiles),
  ]);
  const profileMap = new Map(profiles.map((p) => [p.teacherId, p]));

  let created = 0;
  for (const t of teacherRows) {
    if (skipTeacherIds.has(t.id)) continue;
    const payType: PayType = profileMap.get(t.id)?.payType ?? 'PER_CLASS';
    if (!belongs(payType, run)) continue;
    const baseSalary = profileMap.get(t.id)?.baseSalary ?? 0;
    const sharePercent = profileMap.get(t.id)?.sharePercent ?? 0;
    const e = await computeEarnings(t.id, run.periodStart, run.periodEnd, payType, baseSalary, sharePercent, defaultRate);
    // A teacher with nothing but a referral bonus this month still gets a payslip.
    const include = e.earningsAmount > 0 || e.classesCompleted > 0 || (await autoLines(tx, { teacherId: t.id, payType, baseSalary }, run, defaultRate)).length > 0;
    if (!include) continue;
    const [slip] = await tx.insert(payslips).values({
      runId: run.id, teacherId: t.id, payType, baseSalary, sharePercent, ...e,
      grossAmount: e.earningsAmount, netAmount: e.earningsAmount,
    }).returning({ id: payslips.id });
    await syncAutoLines(tx, slip.id, run, defaultRate);
    created++;
  }
  return created;
}

export async function createPayrollRunAdmin({ body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const [session] = body?.sessionId ? await db.select().from(academicSessions).where(eq(academicSessions.id, String(body.sessionId))).limit(1) : [];
    if (body?.sessionId && !session) throw new HttpError(404, 'Academic session not found.');
    const period = session ? `session:${session.id}` : String(body?.period || '');
    const bounds = session ? sessionBounds(session) : periodBoundsFromString(period);
    if (!bounds) throw new HttpError(400, 'Choose a month or an academic session.');
    if (bounds.periodStart > new Date()) throw new HttpError(400, `Cannot generate payroll for a ${session ? 'session' : 'month'} that has not started.`);
    const label = runLabel({ period, label: session?.name });

    const existing = await db.select({ id: payrollRuns.id }).from(payrollRuns).where(eq(payrollRuns.period, period)).limit(1);
    if (existing[0]) throw new HttpError(409, `A payroll run for ${label} already exists.`);

    const run = await db.transaction(async (tx) => {
      const [created] = await tx.insert(payrollRuns).values({ period, ...bounds, sessionId: session?.id ?? null, label: session?.name ?? null, createdBy: admin.id }).returning();
      const count = await buildPayslipsForRun(tx, created, new Set());
      if (count === 0) throw new HttpError(400, session ? 'No teacher is paid per session. Set that first under Pay profiles.' : `No teacher has completed classes or a salary profile for ${label} - nothing to pay.`);
      return created;
    });

    await createAuditLog('PAYROLL_RUN_CREATED', `Admin generated the ${label} payroll run.`, admin.id, { runId: run.id, period });
    return { success: true, run };
  } catch (err: any) {
    // The unique constraint on `period` is the real race guard (two admins clicking Generate at once).
    if (err?.code === '23505' || err?.cause?.code === '23505') { set.status = 409; return { success: false, error: 'A payroll run for that period already exists.' }; }
    return fail(set, err, 'createPayrollRunAdmin');
  }
}

export async function getPayrollRunAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const run = await loadRun(params.id);
    const rows = await db.select({ payslip: payslips, teacherName: users.fullName, teacherEmail: users.email })
      .from(payslips).leftJoin(users, eq(payslips.teacherId, users.id))
      .where(eq(payslips.runId, run.id)).orderBy(asc(users.fullName));
    return { success: true, run: { ...run, periodLabel: runLabel(run), isCurrentMonth: run.periodEnd > new Date() }, payslips: await serializePayslips(rows) };
  } catch (err: any) { return fail(set, err, 'getPayrollRunAdmin'); }
}

export async function deletePayrollRunAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const deleted = await db.delete(payrollRuns).where(and(eq(payrollRuns.id, params.id), eq(payrollRuns.status, 'DRAFT'))).returning({ id: payrollRuns.id });
    if (!deleted[0]) {
      await loadRun(params.id);
      throw new HttpError(409, 'Only a DRAFT run can be deleted.');
    }
    return { success: true };
  } catch (err: any) { return fail(set, err, 'deletePayrollRunAdmin'); }
}

// Re-snapshots earnings for every payslip in a DRAFT run (picks up newly
// completed classes, a changed profile or a changed batch rate) and adds any
// teacher who has since become eligible. Line items are left untouched.
export async function recomputePayrollRunAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const run = await loadRun(params.id);
    if (run.status !== 'DRAFT') throw new HttpError(409, 'Only a DRAFT run can be recomputed.');
    const defaultRate = await getDefaultRate();

    const added = await db.transaction(async (tx) => {
      const current = await tx.select().from(payslips).where(eq(payslips.runId, run.id));
      for (const p of current) {
        const profile = await loadProfile(p.teacherId);
        if (!belongs(profile.payType, run)) {
          // The pay model changed since. Drop the payslip, unless the admin added lines of their own to it.
          const [own] = await tx.select({ id: payslipLineItems.id }).from(payslipLineItems).where(and(eq(payslipLineItems.payslipId, p.id), isNull(payslipLineItems.sourceKey))).limit(1);
          if (!own) { await tx.delete(payslips).where(eq(payslips.id, p.id)); continue; }
          await tx.update(payslips).set({ payType: profile.payType, baseSalary: 0, sharePercent: 0, classesCompleted: 0, classBreakdown: [], earningsAmount: 0 }).where(eq(payslips.id, p.id));
          await syncAutoLines(tx, p.id, run, defaultRate);
          continue;
        }
        const e = await computeEarnings(p.teacherId, run.periodStart, run.periodEnd, profile.payType, profile.baseSalary, profile.sharePercent, defaultRate);
        await tx.update(payslips).set({ payType: profile.payType, baseSalary: profile.baseSalary, sharePercent: profile.sharePercent, ...e }).where(eq(payslips.id, p.id));
        await syncAutoLines(tx, p.id, run, defaultRate);
      }
      return buildPayslipsForRun(tx, run, new Set(current.map((p) => p.teacherId)));
    });
    return { success: true, added };
  } catch (err: any) { return fail(set, err, 'recomputePayrollRunAdmin'); }
}

export async function addPayslipToRunAdmin({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const run = await loadRun(params.id);
    if (run.status !== 'DRAFT') throw new HttpError(409, 'Payslips can only be added to a DRAFT run.');
    const teacherId = String(body?.teacherId || '');
    const teacherRows = await db.select({ id: teachers.id }).from(teachers).where(eq(teachers.id, teacherId)).limit(1);
    if (!teacherRows[0]) throw new HttpError(404, 'Teacher not found.');
    const dup = await db.select({ id: payslips.id }).from(payslips).where(and(eq(payslips.runId, run.id), eq(payslips.teacherId, teacherId))).limit(1);
    if (dup[0]) throw new HttpError(409, 'This teacher is already in the run.');

    const profile = await loadProfile(teacherId);
    if (!belongs(profile.payType, run)) throw new HttpError(409, run.sessionId ? 'Only teachers paid per session can be in this run.' : 'This teacher is paid per session, so they belong in a session run.');
    const defaultRate = await getDefaultRate();
    const e = await computeEarnings(teacherId, run.periodStart, run.periodEnd, profile.payType, profile.baseSalary, profile.sharePercent, defaultRate);
    const created = await db.transaction(async (tx) => {
      const [slip] = await tx.insert(payslips).values({
        runId: run.id, teacherId, payType: profile.payType, baseSalary: profile.baseSalary, sharePercent: profile.sharePercent, ...e,
        grossAmount: e.earningsAmount, netAmount: e.earningsAmount,
      }).returning();
      await syncAutoLines(tx, slip.id, run, defaultRate);
      return (await tx.select().from(payslips).where(eq(payslips.id, slip.id)))[0];
    });
    return { success: true, payslip: created };
  } catch (err: any) {
    if (err?.code === '23505' || err?.cause?.code === '23505') { set.status = 409; return { success: false, error: 'This teacher is already in the run.' }; }
    return fail(set, err, 'addPayslipToRunAdmin');
  }
}

export async function finalizePayrollRunAdmin({ params, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const run = await loadRun(params.id);
    if (run.status !== 'DRAFT') throw new HttpError(409, 'This run is already finalized.');

    const rows = await db.select({ payslip: payslips, teacherName: users.fullName }).from(payslips)
      .leftJoin(users, eq(payslips.teacherId, users.id)).where(eq(payslips.runId, run.id));
    if (rows.length === 0) throw new HttpError(400, 'This run has no payslips.');
    const bad = rows.filter((r) => r.payslip.netAmount <= 0);
    if (bad.length > 0) {
      throw new HttpError(400, `Net pay must be above ₹0 before finalizing - fix or remove: ${bad.map((r) => r.teacherName || 'Unknown').join(', ')}.`);
    }

    await db.transaction(async (tx) => {
      const updated = await tx.update(payrollRuns).set({ status: 'FINALIZED', finalizedAt: new Date(), finalizedBy: admin.id })
        .where(and(eq(payrollRuns.id, run.id), eq(payrollRuns.status, 'DRAFT'))).returning({ id: payrollRuns.id });
      if (!updated[0]) throw new HttpError(409, 'This run is already finalized.');
      await tx.update(payslips).set({ status: 'FINALIZED' }).where(eq(payslips.runId, run.id));
      const paidReferrals = (await tx.select({ k: payslipLineItems.sourceKey }).from(payslipLineItems).innerJoin(payslips, eq(payslips.id, payslipLineItems.payslipId))
        .where(and(eq(payslips.runId, run.id), sql`${payslipLineItems.sourceKey} like 'referral:%'`))).map((r) => r.k!.slice('referral:'.length));
      if (paidReferrals.length) await tx.update(referrals).set({ rewardStatus: 'APPLIED', rewardAppliedAt: new Date() }).where(inArray(referrals.id, paidReferrals));
    });
    await invalidateCachePattern('schedule:*').catch(() => {});

    const label = runLabel(run);
    await Promise.all(rows.map((r) => createNotification({
      userId: r.payslip.teacherId,
      category: 'SYSTEM',
      type: 'PAYSLIP_FINALIZED',
      title: `Your ${label} payslip is ready`,
      message: payslipFinalizedMessage(label, r.payslip.netAmount),
      metadata: { payslipId: r.payslip.id, runId: run.id, period: run.period },
      email: true,
    })));
    await createAuditLog('PAYROLL_RUN_FINALIZED', `Admin finalized the ${label} payroll run (${rows.length} payslips).`, admin.id, { runId: run.id, period: run.period });
    return { success: true };
  } catch (err: any) { return fail(set, err, 'finalizePayrollRunAdmin'); }
}

// ── Admin: payslip lines / removal / payment ────────────────────────────

async function requireDraftPayslip(payslipId: string) {
  const { payslip, run } = await loadPayslipWithRun(payslipId);
  if (run.status !== 'DRAFT' || payslip.status !== 'DRAFT') throw new HttpError(409, 'A finalized payslip can no longer be edited.');
  return payslip;
}

function parseLineBody(body: any) {
  const type = body?.type as LineType;
  if (!LINE_TYPES.includes(type)) throw new HttpError(400, 'type must be BONUS, INCENTIVE or DEDUCTION.');
  const label = String(body?.label || '').trim();
  if (!label || label.length > 80) throw new HttpError(400, 'A label (up to 80 characters) is required.');
  const reason = body?.reason ? String(body.reason).trim().slice(0, 500) : null;
  return { type, label, amount: parseAmount(body?.amount, 'amount'), reason };
}

export async function addPayslipLineAdmin({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const payslip = await requireDraftPayslip(params.id);
    const values = parseLineBody(body);
    await db.transaction(async (tx) => {
      await tx.insert(payslipLineItems).values({ payslipId: payslip.id, ...values, createdBy: admin.id });
      await applyTotals(tx, payslip.id);
    });
    return { success: true };
  } catch (err: any) { return fail(set, err, 'addPayslipLineAdmin'); }
}

export async function updatePayslipLineAdmin({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const payslip = await requireDraftPayslip(params.id);
    const values = parseLineBody(body);
    await db.transaction(async (tx) => {
      const updated = await tx.update(payslipLineItems).set(values)
        .where(and(eq(payslipLineItems.id, params.lineId), eq(payslipLineItems.payslipId, payslip.id))).returning({ id: payslipLineItems.id });
      if (!updated[0]) throw new HttpError(404, 'Line item not found.');
      await applyTotals(tx, payslip.id);
    });
    return { success: true };
  } catch (err: any) { return fail(set, err, 'updatePayslipLineAdmin'); }
}

export async function deletePayslipLineAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const payslip = await requireDraftPayslip(params.id);
    await db.transaction(async (tx) => {
      const deleted = await tx.delete(payslipLineItems)
        .where(and(eq(payslipLineItems.id, params.lineId), eq(payslipLineItems.payslipId, payslip.id))).returning({ id: payslipLineItems.id });
      if (!deleted[0]) throw new HttpError(404, 'Line item not found.');
      await applyTotals(tx, payslip.id);
    });
    return { success: true };
  } catch (err: any) { return fail(set, err, 'deletePayslipLineAdmin'); }
}

export async function removePayslipAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const payslip = await requireDraftPayslip(params.id);
    await db.delete(payslips).where(eq(payslips.id, payslip.id));
    return { success: true };
  } catch (err: any) { return fail(set, err, 'removePayslipAdmin'); }
}

// Admin needs the real (unmasked) bank/UPI details to make the transfer -
// scoped to a payslip so it can only be pulled while genuinely paying one.
export async function getPayslipPayoutDetailsAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const { payslip } = await loadPayslipWithRun(params.id);
    const rows = await db.select().from(teacherPayoutDetails).where(eq(teacherPayoutDetails.teacherId, payslip.teacherId)).limit(1);
    if (!rows[0]) throw new HttpError(404, 'This teacher has not set up payout details yet.');
    return { success: true, details: rows[0] };
  } catch (err: any) { return fail(set, err, 'getPayslipPayoutDetailsAdmin'); }
}

export async function payPayslipAdmin({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const { payslip, run } = await loadPayslipWithRun(params.id);
    if (payslip.status !== 'FINALIZED') throw new HttpError(409, payslip.status === 'PAID' ? 'This payslip is already marked paid.' : 'Finalize the run before marking payslips paid.');

    const proofUrl = String(body?.proofUrl || '').trim();
    const transactionId = String(body?.transactionId || '').trim();
    if (!proofUrl) throw new HttpError(400, 'proofUrl (a screenshot/receipt of the transfer) is required.');
    if (!transactionId) throw new HttpError(400, 'transactionId (the bank/UPI reference for this transfer) is required.');
    if (transactionId.length > 100) throw new HttpError(400, 'transactionId is too long.');

    const payout = await db.select({ id: teacherPayoutDetails.teacherId }).from(teacherPayoutDetails).where(eq(teacherPayoutDetails.teacherId, payslip.teacherId)).limit(1);
    if (!payout[0]) throw new HttpError(400, 'This teacher has not set up payout details yet.');

    // Conditional on status so two admins (or a double-click) can't both "pay" the same payslip.
    const [updated] = await db.update(payslips).set({
      status: 'PAID', transactionId, proofUrl,
      paidNotes: body?.notes ? String(body.notes).trim().slice(0, 500) : null,
      paidAt: new Date(), paidBy: admin.id,
    }).where(and(eq(payslips.id, payslip.id), eq(payslips.status, 'FINALIZED'))).returning();
    if (!updated) throw new HttpError(409, 'This payslip is already marked paid.');
    await invalidateCachePattern('schedule:*').catch(() => {});

    const label = runLabel(run);
    await createNotification({
      userId: payslip.teacherId,
      category: 'SYSTEM',
      type: 'PAYSLIP_PAID',
      title: 'Salary sent!',
      message: payslipPaidMessage(label, payslip.netAmount, transactionId),
      metadata: { payslipId: payslip.id, runId: run.id, period: run.period },
      email: true,
    });
    await createAuditLog('PAYSLIP_PAID', `Admin marked a ${label} payslip paid (₹${payslip.netAmount}).`, admin.id, { payslipId: payslip.id, runId: run.id });
    return { success: true, payslip: { ...updated, proofUrl: await signRecordingUrl(updated.proofUrl) } };
  } catch (err: any) { return fail(set, err, 'payPayslipAdmin'); }
}

// ── Teacher: read-only ──────────────────────────────────────────────────

export async function getMyPayslips({ headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const rows = await db.select({ payslip: payslips, period: payrollRuns.period, label: payrollRuns.label }).from(payslips)
      .innerJoin(payrollRuns, eq(payslips.runId, payrollRuns.id))
      .where(and(eq(payslips.teacherId, user.id), inArray(payslips.status, ['FINALIZED', 'PAID'])))
      .orderBy(desc(payrollRuns.periodStart));
    return {
      success: true,
      payslips: rows.map((r) => ({
        id: r.payslip.id, period: r.period, periodLabel: runLabel(r), status: r.payslip.status, payType: r.payslip.payType,
        classesCompleted: r.payslip.classesCompleted, grossAmount: r.payslip.grossAmount, deductionTotal: r.payslip.deductionTotal,
        netAmount: r.payslip.netAmount, paidAt: r.payslip.paidAt,
      })),
    };
  } catch (err: any) { return fail(set, err, 'getMyPayslips'); }
}

export async function getMyPayslipDetail({ params, headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const { payslip, run } = await loadPayslipWithRun(params.id);
    // 404 (not 403) for someone else's payslip or a still-DRAFT one, so ids don't leak existence.
    if (payslip.teacherId !== user.id || payslip.status === 'DRAFT') throw new HttpError(404, 'Payslip not found.');
    const lines = await db.select().from(payslipLineItems).where(eq(payslipLineItems.payslipId, payslip.id)).orderBy(asc(payslipLineItems.createdAt));
    return {
      success: true,
      payslip: { ...payslip, period: run.period, periodLabel: runLabel(run), teacherName: user.fullName, proofUrl: await signRecordingUrl(payslip.proofUrl), lines },
    };
  } catch (err: any) { return fail(set, err, 'getMyPayslipDetail'); }
}

// Live running estimate for the current calendar month - earnings only,
// before any bonus/deduction lines the admin adds when generating the run.
export async function getMyCurrentPayroll({ headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const profile = await loadProfile(user.id);
    const today = todayIST();
    const [session] = profile.payType === 'SESSION'
      ? await db.select().from(academicSessions).where(and(lte(academicSessions.startDate, today), gte(academicSessions.endDate, today))).orderBy(desc(academicSessions.isCurrent)).limit(1) : [];
    const period = session ? `session:${session.id}` : currentPeriod();
    const bounds = session ? sessionBounds(session) : periodBoundsFromString(period)!;
    const e = await computeEarnings(user.id, bounds.periodStart, bounds.periodEnd, profile.payType, profile.baseSalary, profile.sharePercent, await getDefaultRate());
    return { success: true, period, periodLabel: runLabel({ period, label: session?.name }), payType: profile.payType, baseSalary: profile.baseSalary, sharePercent: profile.sharePercent, ...e };
  } catch (err: any) { return fail(set, err, 'getMyCurrentPayroll'); }
}
