import { db } from '../../shared/db';
import { payments, batches, users, feeInstallments, feePlans } from '../../shared/schema';
import { eq, and, desc, or } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { createNotification } from '../../shared/notificationHelper';
import { paymentReceivedByTeacher, paymentConfirmedForStudent, paymentReminder } from '../../shared/email/templates/paymentNotifications';
import { fetchPaymentDetails, isTestModeConfigured } from './razorpay';
import { getCache, setCache } from '../../shared/redis';

// Captured/existence state on Razorpay is immutable once set, so this is
// cached hard rather than re-checked every request.
const REAL_PAYMENT_CACHE_TTL = 60 * 60 * 24 * 30; // 30 days

// Confirms a payment actually exists on Razorpay under whichever key this
// environment currently has configured live. Catches two historical-data
// cases our local `status: 'paid'` column can't tell apart on its own: rows
// captured under a test-mode key before this env was switched to a live
// key (404s here - a test-mode payment simply doesn't exist in the live
// sandbox), and legacy rows created by payForBatch's mocked/bypassed
// success path (no razorpayPaymentId at all). Used everywhere payments are
// listed/aggregated as revenue - NOT used to gate batch/course access
// (see getTrialStatus's own payments.status==='paid' check), since flipping
// a fake-but-locally-'paid' row's status could revoke a real student's
// already-granted access rather than just fixing what admin/teacher/student
// see in a revenue statement.
export async function isRealPayment(razorpayPaymentId: string | null): Promise<boolean> {
  if (!razorpayPaymentId) return false;
  const cacheKey = `payment:verified-live:${razorpayPaymentId}`;
  try {
    const cached = await getCache<boolean>(cacheKey);
    if (cached !== null && cached !== undefined) return cached;
  } catch {
    // fall through to a live check if Redis is unavailable
  }
  let real = false;
  try {
    await fetchPaymentDetails(razorpayPaymentId);
    real = true;
  } catch {
    real = false;
  }
  await setCache(cacheKey, real, REAL_PAYMENT_CACHE_TTL).catch(() => {});
  return real;
}

export async function filterRealPayments<T extends { razorpayPaymentId: string | null }>(rows: T[]): Promise<T[]> {
  const flags = await Promise.all(rows.map((r) => isRealPayment(r.razorpayPaymentId)));
  return rows.filter((_, i) => flags[i]);
}

function serializePayment(p: any, batch?: any) {
  return {
    id: p.id,
    batchId: p.batchId,
    studentId: p.studentId,
    amount: p.amount,
    status: p.status,
    createdAt: p.createdAt,
    paidAt: p.paidAt,
    batch: batch ? { id: batch.id, name: batch.name, subject: batch.subject, grade: batch.grade } : undefined,
  };
}

export async function getStudentPayments({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const allRows = await db.select({
      id: payments.id,
      batchId: payments.batchId,
      studentId: payments.studentId,
      amount: payments.amount,
      status: payments.status,
      createdAt: payments.createdAt,
      paidAt: payments.paidAt,
      razorpayPaymentId: payments.razorpayPaymentId,
      batchName: batches.name,
      batchSubject: batches.subject,
      batchGrade: batches.grade,
    })
      .from(payments)
      .innerJoin(batches, eq(payments.batchId, batches.id))
      .where(eq(payments.studentId, user.id));
    // No filterRealPayments here, unlike getAdminPayments below - that check
    // exists to keep admin's aggregate revenue honest (exclude test-mode/
    // mocked captures from what's reported as real income), but it has no
    // business hiding a student's own confirmed payment from their own
    // history. A 'paid' row with no razorpayPaymentId is a manually-recorded
    // (e.g. cash/UPI) payment, not fake - the student already knows they
    // paid it and must be able to see it here regardless.
    const rows = allRows;

    return {
      success: true,
      payments: rows.map((p) => ({
        id: p.id,
        batchId: p.batchId,
        amount: p.amount,
        status: p.status,
        createdAt: p.createdAt,
        paidAt: p.paidAt,
        batch: { name: p.batchName, subject: p.batchSubject, grade: p.batchGrade },
      })),
    };
  } catch (err: any) {
    console.error('getStudentPayments Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

// Student-facing counterpart of getAdminPaymentRazorpayDetails below - same
// live-fetch-on-demand shape, just ownership-scoped to the caller's own
// payment instead of admin-only. A student can see the full Razorpay detail
// (method/bank/UPI/card/failure reason) of their own payment, never anyone
// else's.
export async function getStudentPaymentRazorpayDetails({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const rows = await db.select().from(payments).where(eq(payments.id, params.id)).limit(1);
    if (rows.length === 0) {
      set.status = 404; return { success: false, error: 'Payment record not found.' };
    }
    const payment = rows[0];
    if (payment.studentId !== user.id) {
      set.status = 403; return { success: false, error: 'Forbidden: not your payment.' };
    }

    if (!payment.razorpayPaymentId) {
      return { success: true, hasRazorpayPayment: false };
    }

    try {
      const details = await fetchPaymentDetails(payment.razorpayPaymentId);
      return { success: true, hasRazorpayPayment: true, details };
    } catch (gatewayErr: any) {
      return {
        success: true,
        hasRazorpayPayment: true,
        gatewayUnavailable: true,
        gatewayError: gatewayErr.message,
        fallback: {
          id: payment.razorpayPaymentId,
          orderId: payment.razorpayOrderId,
          amount: payment.amount,
          status: payment.status,
          createdAt: payment.createdAt,
          paidAt: payment.paidAt,
        },
      };
    }
  } catch (err: any) {
    console.error('getStudentPaymentRazorpayDetails Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 502;
    return { success: false, error: err.message };
  }
}

/**
 * Marks a payment as paid. Razorpay is bypassed for now - this is a direct mock
 * "success" - but the shape (razorpayOrderId/razorpayPaymentId columns already on
 * the table) means swapping in real order-creation + webhook verification later
 * doesn't need a schema change, just replacing this handler's body.
 */
export async function payForBatch({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const rows = await db.select().from(payments)
      .where(and(eq(payments.id, params.id), eq(payments.studentId, user.id)))
      .limit(1);

    if (rows.length === 0) {
      set.status = 404; return { success: false, error: 'Payment record not found.' };
    }
    if (rows[0].status === 'paid') {
      return { success: true, payment: serializePayment(rows[0]) };
    }

    const updated = await db.update(payments)
      .set({ status: 'paid', paidAt: new Date() })
      .where(eq(payments.id, params.id))
      .returning();

    try {
      const batchRows = await db.select().from(batches).where(eq(batches.id, rows[0].batchId)).limit(1);
      if (batchRows.length > 0) {
        await createNotification({
          userId: batchRows[0].teacherId,
          category: 'SYSTEM',
          type: 'PAYMENT_RECEIVED',
          title: 'Payment received',
          message: paymentReceivedByTeacher(user.fullName || user.email, batchRows[0].name),
          metadata: { batchId: batchRows[0].id, studentId: user.id },
          email: true,
        });

        // The payer previously got no confirmation at all beyond a client-side
        // toast that closed instantly - a real in-app + email confirmation.
        await createNotification({
          userId: user.id,
          category: 'SYSTEM',
          type: 'PAYMENT_CONFIRMED',
          title: 'Payment successful',
          message: paymentConfirmedForStudent(batchRows[0].name),
          metadata: { batchId: batchRows[0].id, paymentId: params.id },
          email: true,
        });
      }
    } catch (e) {
      console.warn('[Notify] Failed to notify of payment:', e);
    }

    return { success: true, payment: serializePayment(updated[0]) };
  } catch (err: any) {
    console.error('payForBatch Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

// Admin "Retry Link" action on a failed/pending payment. Razorpay checkout
// has to run in the paying student's own browser session - admin can't
// complete it on their behalf - so this sends the student a real
// notification (in-app + email) prompting them to retry from their own
// payments page, rather than faking a server-side retry that isn't
// architecturally possible.
export async function remindPayment({ params, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select().from(payments).where(eq(payments.id, params.id)).limit(1);
    if (rows.length === 0) {
      set.status = 404; return { success: false, error: 'Payment record not found.' };
    }
    const payment = rows[0];
    if (payment.status !== 'failed' && payment.status !== 'pending') {
      set.status = 400; return { success: false, error: 'Only failed or pending payments can be reminded.' };
    }

    const batchRows = await db.select().from(batches).where(eq(batches.id, payment.batchId)).limit(1);
    const batchName = batchRows[0]?.name || 'your batch';

    await createNotification({
      userId: payment.studentId,
      category: 'SYSTEM',
      type: 'PAYMENT_REMINDER',
      title: 'Payment reminder',
      message: paymentReminder(payment.amount, batchName, payment.status),
      metadata: { paymentId: payment.id, batchId: payment.batchId },
      email: true,
    });

    return { success: true };
  } catch (err: any) {
    console.error('remindPayment Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

export async function getAdminPayments({ headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const allRows = await db.select({
      id: payments.id,
      batchId: payments.batchId,
      studentId: payments.studentId,
      amount: payments.amount,
      status: payments.status,
      createdAt: payments.createdAt,
      paidAt: payments.paidAt,
      razorpayOrderId: payments.razorpayOrderId,
      razorpayPaymentId: payments.razorpayPaymentId,
      batchName: batches.name,
      batchSubject: batches.subject,
      batchGrade: batches.grade,
      studentName: users.fullName,
      studentEmail: users.email,
    })
      .from(payments)
      .innerJoin(batches, eq(payments.batchId, batches.id))
      .innerJoin(users, eq(payments.studentId, users.id))
      .orderBy(desc(payments.createdAt));
    // Same fix as getStudentPayments above: a 'pending' row has no
    // razorpayPaymentId by definition, so running filterRealPayments over
    // every row (not just 'paid' ones) silently dropped every unpaid fee -
    // admin's Payments page showed zero pending payments regardless of how
    // many students actually owed fees.
    const paidRows = allRows.filter((p) => p.status === 'paid');
    const otherRows = allRows.filter((p) => p.status !== 'paid');
    const verifiedPaidRows = await filterRealPayments(paidRows);
    // Fees are billed as installments; the payments table only holds older one-off payments.
    const installments = await db.select({
      id: feeInstallments.id, number: feeInstallments.installmentNumber, amount: feeInstallments.amount, status: feeInstallments.status,
      createdAt: feeInstallments.createdAt, dueDate: feeInstallments.dueDate, paidAt: feeInstallments.paidAt,
      razorpayOrderId: feeInstallments.razorpayOrderId, razorpayPaymentId: feeInstallments.razorpayPaymentId,
      batchId: feePlans.batchId, studentId: feePlans.studentId,
      batchName: batches.name, batchSubject: batches.subject, batchGrade: batches.grade, studentName: users.fullName, studentEmail: users.email,
    }).from(feeInstallments)
      .innerJoin(feePlans, eq(feePlans.id, feeInstallments.feePlanId))
      .innerJoin(batches, eq(batches.id, feePlans.batchId))
      .innerJoin(users, eq(users.id, feePlans.studentId))
      .where(or(eq(feeInstallments.status, 'PAID'), eq(feePlans.status, 'ACTIVE')));
    const rows = [
      ...[...verifiedPaidRows, ...otherRows].map((p) => ({ ...p, installment: null as number | null, dueDate: null as Date | null })),
      ...installments.map((i) => ({ ...i, installment: i.number, status: i.status === 'PAID' ? 'paid' as const : 'pending' as const })),
    ].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    return {
      success: true,
      payments: rows.map((p) => ({
        id: p.id,
        batchId: p.batchId,
        amount: p.amount,
        status: p.status,
        createdAt: p.createdAt,
        paidAt: p.paidAt,
        razorpayOrderId: p.razorpayOrderId,
        razorpayPaymentId: p.razorpayPaymentId,
        installment: p.installment,
        dueDate: p.dueDate,
        batch: { name: p.batchName, subject: p.batchSubject, grade: p.batchGrade },
        student: { id: p.studentId, name: p.studentName, email: p.studentEmail },
      })),
    };
  } catch (err: any) {
    console.error('getAdminPayments Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

// Live detail fetch, not mirrored into our own DB - we only ever persist
// razorpayOrderId/razorpayPaymentId (see schema.ts's payments table doc
// comment). Method, bank/UPI/card, fees, and the test-vs-live mode all come
// straight from Razorpay's own Payments API, on demand, when an admin
// actually opens a payment's detail view.
export async function getAdminPaymentRazorpayDetails({ params, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select().from(payments).where(eq(payments.id, params.id)).limit(1);
    if (rows.length === 0) {
      set.status = 404; return { success: false, error: 'Payment record not found.' };
    }
    const payment = rows[0];

    if (!payment.razorpayPaymentId) {
      return { success: true, hasRazorpayPayment: false, testMode: isTestModeConfigured() };
    }

    try {
      const details = await fetchPaymentDetails(payment.razorpayPaymentId);
      return { success: true, hasRazorpayPayment: true, testMode: isTestModeConfigured(), details };
    } catch (gatewayErr: any) {
      // The gateway ID on this record can genuinely 404 on Razorpay - most
      // commonly an older payment made under a different/rotated API key
      // than the one currently configured. That's expected drift, not an
      // outage: degrade to the fields we already have locally instead of
      // surfacing a raw gateway error that reads like the app broke.
      return {
        success: true,
        hasRazorpayPayment: true,
        testMode: isTestModeConfigured(),
        gatewayUnavailable: true,
        gatewayError: gatewayErr.message,
        fallback: {
          id: payment.razorpayPaymentId,
          orderId: payment.razorpayOrderId,
          amount: payment.amount,
          status: payment.status,
          createdAt: payment.createdAt,
          paidAt: payment.paidAt,
        },
      };
    }
  } catch (err: any) {
    console.error('getAdminPaymentRazorpayDetails Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 502;
    return { success: false, error: err.message };
  }
}
