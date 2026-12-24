import { db } from '../../shared/db';
import { feePlans, feeInstallments, batches, cohorts, users } from '../../shared/schema';
import { eq, and, desc, inArray } from 'drizzle-orm';
import { requireAdmin } from './authHelpers';
import { verifyToken } from '../../shared/authMiddleware';
import { createNotification, createAuditLog } from '../../shared/notificationHelper';
import { applyCredits } from './feeCredits';
import { feeAllocatedOnEnrollment, feePlanCancelled } from '../../shared/email/templates/paymentNotifications';

// Default EMI month count offered when the enrollment call site doesn't pass
// one explicitly (createManualBatch's bulk student-add flow has no per-student
// fee-terms UI yet) - admin can change this per-plan afterwards via
// updateFeePlanAdmin, as long as the student hasn't picked FULL/EMI yet.
const DEFAULT_INSTALLMENT_COUNT = 3;

function splitInstallmentAmounts(totalAmount: number, count: number): number[] {
  const base = Math.floor(totalAmount / count);
  const amounts = new Array(count).fill(base);
  amounts[count - 1] += totalAmount - base * count; // last installment absorbs the rounding remainder
  return amounts;
}

function monthsFromNow(n: number): Date {
  const d = new Date();
  d.setMonth(d.getMonth() + n);
  return d;
}

function serializeInstallment(i: typeof feeInstallments.$inferSelect) {
  return {
    id: i.id,
    installmentNumber: i.installmentNumber,
    amount: i.amount,
    dueDate: i.dueDate,
    status: i.status,
    razorpayOrderId: i.razorpayOrderId,
    razorpayPaymentId: i.razorpayPaymentId,
    paidAt: i.paidAt,
  };
}

async function getInstallments(feePlanId: string) {
  const rows = await db.select().from(feeInstallments)
    .where(eq(feeInstallments.feePlanId, feePlanId))
    .orderBy(feeInstallments.installmentNumber);
  return rows.map(serializeInstallment);
}

/**
 * Internal helper called from every real enrollment path (self-serve approval,
 * registration approval, admin-direct batch add) - not an HTTP handler. Creates
 * a feePlan with no installments yet and planType left null; the student picks
 * FULL/EMI later from their fees tab (chooseFeePlanTypeStudent below), which is
 * when installment rows actually get created.
 */
export async function allocateFeePlan(params: {
  batchId: string;
  studentId: string;
  totalAmount?: number;
  installmentCount?: number;
  createdBy?: string | null;
}) {
  const { batchId, studentId, createdBy = null } = params;

  let totalAmount = params.totalAmount;
  if (totalAmount === undefined) {
    const rows = await db.select({ fee: cohorts.fee })
      .from(batches).innerJoin(cohorts, eq(batches.cohortId, cohorts.id))
      .where(eq(batches.id, batchId)).limit(1);
    totalAmount = rows[0]?.fee ?? 0;
  }
  if (totalAmount <= 0) return null; // free batch - no fee plan needed

  const existing = await db.select().from(feePlans)
    .where(and(eq(feePlans.batchId, batchId), eq(feePlans.studentId, studentId), eq(feePlans.status, 'ACTIVE')))
    .limit(1);
  if (existing.length > 0) return existing[0]; // already allocated - matches the DB's one-active-plan constraint

  const [plan] = await db.insert(feePlans).values({
    batchId,
    studentId,
    totalAmount,
    installmentCount: params.installmentCount ?? DEFAULT_INSTALLMENT_COUNT,
    createdBy,
  }).returning();
  // Sets off any deduction the student earned before this plan existed.
  await db.transaction((tx) => applyCredits(tx, studentId));

  try {
    const batchRows = await db.select({ name: batches.name }).from(batches).where(eq(batches.id, batchId)).limit(1);
    await createNotification({
      userId: studentId,
      category: 'SYSTEM',
      type: 'FEE_ALLOCATED',
      title: 'Fees due',
      message: feeAllocatedOnEnrollment(totalAmount, batchRows[0]?.name || 'your batch'),
      metadata: { feePlanId: plan.id, batchId },
      email: true,
    });
  } catch (e) {
    console.warn('[FeePlan] Failed to notify of fee allocation:', e);
  }

  return plan;
}

// ── Admin ─────────────────────────────────────────────────────────────────────

export async function listFeePlansAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);

    const rows = await db.select({
      id: feePlans.id,
      batchId: feePlans.batchId,
      studentId: feePlans.studentId,
      totalAmount: feePlans.totalAmount,
      planType: feePlans.planType,
      installmentCount: feePlans.installmentCount,
      status: feePlans.status,
      overrideUntil: feePlans.overrideUntil,
      createdAt: feePlans.createdAt,
      batchName: batches.name,
      studentName: users.fullName,
      studentEmail: users.email,
    })
      .from(feePlans)
      .innerJoin(batches, eq(feePlans.batchId, batches.id))
      .innerJoin(users, eq(feePlans.studentId, users.id))
      .orderBy(desc(feePlans.createdAt));

    const installmentRows = rows.length
      ? await db.select().from(feeInstallments).where(inArray(feeInstallments.feePlanId, rows.map((r) => r.id)))
      : [];
    const byPlan = new Map<string, typeof installmentRows>();
    for (const i of installmentRows) {
      if (!byPlan.has(i.feePlanId)) byPlan.set(i.feePlanId, []);
      byPlan.get(i.feePlanId)!.push(i);
    }

    return {
      success: true,
      feePlans: rows.map((r) => ({
        id: r.id,
        batchId: r.batchId,
        totalAmount: r.totalAmount,
        planType: r.planType,
        installmentCount: r.installmentCount,
        status: r.status,
        overrideUntil: r.overrideUntil,
        createdAt: r.createdAt,
        batch: { name: r.batchName },
        student: { id: r.studentId, name: r.studentName, email: r.studentEmail },
        installments: (byPlan.get(r.id) || []).sort((a, b) => a.installmentNumber - b.installmentNumber).map(serializeInstallment),
      })),
    };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('listFeePlansAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function createAdHocFeeAdmin({ body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const { batchId, studentId, totalAmount, installmentCount } = body || {};
    if (!batchId || !studentId || !totalAmount || totalAmount <= 0) {
      set.status = 400;
      return { success: false, error: 'batchId, studentId and a positive totalAmount are required.' };
    }
    const alreadyActive = await db.select({ id: feePlans.id }).from(feePlans)
      .where(and(eq(feePlans.batchId, batchId), eq(feePlans.studentId, studentId), eq(feePlans.status, 'ACTIVE')))
      .limit(1);
    if (alreadyActive.length > 0) {
      set.status = 400;
      return { success: false, error: 'This student already has an active fee plan for this batch. Cancel it first, or edit it directly.' };
    }
    const plan = await allocateFeePlan({ batchId, studentId, totalAmount, installmentCount, createdBy: admin.id });
    if (!plan) {
      set.status = 400;
      return { success: false, error: 'Fee plan was not created (amount resolved to 0).' };
    }
    await createAuditLog('FEE_PLAN_CREATED', `Admin created a ₹${totalAmount} fee plan.`, admin.id, { feePlanId: plan.id, batchId, studentId });
    return { success: true, feePlan: plan };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('createAdHocFeeAdmin Error:', err);
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function updateFeePlanAdmin({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const rows = await db.select().from(feePlans).where(eq(feePlans.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Fee plan not found.' }; }
    const plan = rows[0];
    if (plan.planType !== null) {
      set.status = 400;
      return { success: false, error: 'Cannot edit terms after the student has already chosen a payment plan.' };
    }
    const { totalAmount, installmentCount } = body || {};
    const [updated] = await db.update(feePlans).set({
      totalAmount: totalAmount ?? plan.totalAmount,
      installmentCount: installmentCount ?? plan.installmentCount,
    }).where(eq(feePlans.id, plan.id)).returning();
    void admin;
    return { success: true, feePlan: updated };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('updateFeePlanAdmin Error:', err);
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function cancelFeePlanAdmin({ params, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const rows = await db.select().from(feePlans).where(eq(feePlans.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Fee plan not found.' }; }

    const [updated] = await db.update(feePlans).set({ status: 'CANCELLED' }).where(eq(feePlans.id, params.id)).returning();
    // Installment rows are left as-is (not deleted/rewritten) for a clean
    // payment-history record - feeAccessGuard.ts short-circuits on
    // feePlans.status !== 'ACTIVE' before ever inspecting installment status,
    // so a cancelled plan's unpaid/blocked installments stop being enforced
    // immediately without needing a second write here.

    try {
      const batchRows = await db.select({ name: batches.name }).from(batches).where(eq(batches.id, updated.batchId)).limit(1);
      await createNotification({
        userId: updated.studentId,
        category: 'SYSTEM',
        type: 'FEE_PLAN_CANCELLED',
        title: 'Fee plan cancelled',
        message: feePlanCancelled(batchRows[0]?.name || 'your batch'),
        metadata: { feePlanId: updated.id },
        email: true,
      });
    } catch (e) {
      console.warn('[FeePlan] Failed to notify of cancellation:', e);
    }

    await createAuditLog('FEE_PLAN_CANCELLED', `Admin cancelled a fee plan.`, admin.id, { feePlanId: params.id });
    return { success: true, feePlan: updated };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('cancelFeePlanAdmin Error:', err);
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function grantOverrideAdmin({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const days = Number(body?.days);
    if (!days || days <= 0) {
      set.status = 400;
      return { success: false, error: 'days must be a positive number.' };
    }
    const rows = await db.select().from(feePlans).where(eq(feePlans.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Fee plan not found.' }; }

    const overrideUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const [updated] = await db.update(feePlans).set({ overrideUntil }).where(eq(feePlans.id, params.id)).returning();

    await createAuditLog('FEE_OVERRIDE_GRANTED', `Admin granted a ${days}-day access override.`, admin.id, { feePlanId: params.id, overrideUntil });
    return { success: true, feePlan: updated };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('grantOverrideAdmin Error:', err);
    set.status = 500; return { success: false, error: err.message };
  }
}

// ── Student ───────────────────────────────────────────────────────────────────

export async function getMyFeePlansStudent({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select({
      id: feePlans.id, batchId: feePlans.batchId, totalAmount: feePlans.totalAmount,
      planType: feePlans.planType, installmentCount: feePlans.installmentCount,
      status: feePlans.status, overrideUntil: feePlans.overrideUntil, createdAt: feePlans.createdAt,
      batchName: batches.name, batchSubject: batches.subject, batchGrade: batches.grade,
    })
      .from(feePlans)
      .innerJoin(batches, eq(feePlans.batchId, batches.id))
      .where(eq(feePlans.studentId, user.id))
      .orderBy(desc(feePlans.createdAt));

    const feePlansOut = await Promise.all(rows.map(async (r) => ({
      id: r.id,
      batchId: r.batchId,
      totalAmount: r.totalAmount,
      planType: r.planType,
      installmentCount: r.installmentCount,
      status: r.status,
      overrideUntil: r.overrideUntil,
      createdAt: r.createdAt,
      batch: { name: r.batchName, subject: r.batchSubject, grade: r.batchGrade },
      installments: await getInstallments(r.id),
    })));

    return { success: true, feePlans: feePlansOut };
  } catch (err: any) {
    console.error('getMyFeePlansStudent Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Student's one-time choice between paying in full or spreading it across the
// admin-set installmentCount. Only creates the installment schedule - actual
// Razorpay orders are created per-installment on demand in
// feePaymentControllers.ts, not eagerly here.
export async function chooseFeePlanTypeStudent({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { planType } = body || {};
    if (planType !== 'FULL' && planType !== 'EMI') {
      set.status = 400;
      return { success: false, error: "planType must be 'FULL' or 'EMI'." };
    }
    const rows = await db.select().from(feePlans).where(eq(feePlans.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Fee plan not found.' }; }
    const plan = rows[0];
    if (plan.studentId !== user.id) { set.status = 403; return { success: false, error: 'Forbidden: not your fee plan.' }; }
    if (plan.status !== 'ACTIVE') { set.status = 400; return { success: false, error: `Cannot choose a payment plan on a ${plan.status.toLowerCase()} fee plan.` }; }
    if (plan.planType !== null) { set.status = 400; return { success: false, error: 'Payment plan already chosen.' }; }

    const count = planType === 'FULL' ? 1 : plan.installmentCount;
    const amounts = splitInstallmentAmounts(plan.totalAmount, count);
    const installmentRows = amounts.map((amount, idx) => ({
      feePlanId: plan.id,
      installmentNumber: idx + 1,
      amount,
      dueDate: idx === 0 ? new Date() : monthsFromNow(idx),
      status: 'DUE' as const,
    }));
    await db.insert(feeInstallments).values(installmentRows);

    const [updated] = await db.update(feePlans).set({
      planType, installmentCount: count,
    }).where(eq(feePlans.id, plan.id)).returning();

    return { success: true, feePlan: updated, installments: await getInstallments(plan.id) };
  } catch (err: any) {
    console.error('chooseFeePlanTypeStudent Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
