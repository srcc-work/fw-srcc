import { db } from '../../shared/db';
import { feePlans, feeInstallments, batches } from '../../shared/schema';
import { eq, and, inArray, ne } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { createOrderFor, isOrderFor, verifyOrderPaymentSignature } from './razorpay';
import { afterFeePaid } from './feeCredits';
import { createNotification } from '../../shared/notificationHelper';
import { paymentConfirmedForStudent } from '../../shared/email/templates/paymentNotifications';

async function loadOwnedPlan(feePlanId: string, studentId: string) {
  const rows = await db.select().from(feePlans).where(eq(feePlans.id, feePlanId)).limit(1);
  if (rows.length === 0) return { error: 'not_found' as const };
  if (rows[0].studentId !== studentId) return { error: 'forbidden' as const };
  return { plan: rows[0] };
}

export async function maybeCompleteFeePlan(feePlanId: string) {
  const rows = await db.select({ status: feeInstallments.status }).from(feeInstallments).where(eq(feeInstallments.feePlanId, feePlanId));
  if (rows.length > 0 && rows.every((r) => r.status === 'PAID')) {
    await db.update(feePlans).set({ status: 'COMPLETED' }).where(eq(feePlans.id, feePlanId));
  }
}

async function notifyPaymentConfirmed(studentId: string, batchId: string, feePlanId: string) {
  try {
    const batchRows = await db.select({ name: batches.name }).from(batches).where(eq(batches.id, batchId)).limit(1);
    await createNotification({
      userId: studentId,
      category: 'SYSTEM',
      type: 'FEE_PAYMENT_CONFIRMED',
      title: 'Payment successful',
      message: paymentConfirmedForStudent(batchRows[0]?.name || 'your batch'),
      metadata: { feePlanId },
      email: true,
    });
  } catch (e) {
    console.warn('[FeePayment] Failed to notify of payment confirmation:', e);
  }
}

// ── Per-installment order + verify (also covers a FULL plan's single
// installment - see chooseFeePlanTypeStudent, no separate "full payment"
// order code path needed) ──────────────────────────────────────────────────

export async function createInstallmentOrderStudent({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select().from(feeInstallments).where(eq(feeInstallments.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Installment not found.' }; }
    const installment = rows[0];

    const owned = await loadOwnedPlan(installment.feePlanId, user.id);
    if (owned.error === 'not_found') { set.status = 404; return { success: false, error: 'Fee plan not found.' }; }
    if (owned.error === 'forbidden') { set.status = 403; return { success: false, error: 'Forbidden: not your installment.' }; }
    if (installment.status === 'PAID') { set.status = 400; return { success: false, error: 'Already paid.' }; }

    const order = await createOrderFor('inst', installment.id, installment.amount);
    await db.update(feeInstallments).set({ razorpayOrderId: order.id }).where(eq(feeInstallments.id, installment.id));
    return { success: true, order };
  } catch (err: any) {
    console.error('createInstallmentOrderStudent Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function verifyInstallmentPaymentStudent({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body || {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      set.status = 400; return { success: false, error: 'Missing payment verification fields.' };
    }
    const rows = await db.select().from(feeInstallments).where(eq(feeInstallments.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Installment not found.' }; }
    const installment = rows[0];

    const owned = await loadOwnedPlan(installment.feePlanId, user.id);
    if (owned.error === 'not_found') { set.status = 404; return { success: false, error: 'Fee plan not found.' }; }
    if (owned.error === 'forbidden') { set.status = 403; return { success: false, error: 'Forbidden: not your installment.' }; }

    let valid: boolean;
    try {
      valid = verifyOrderPaymentSignature({ orderId: razorpay_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature });
    } catch (err: any) {
      set.status = 500; return { success: false, error: err.message };
    }
    if (!valid) { set.status = 400; return { success: false, error: 'Payment verification failed.' }; }

    if (installment.status === 'PAID') return { success: true, installment };
    if (!(await isOrderFor({ orderId: razorpay_order_id, storedOrderId: installment.razorpayOrderId, purpose: 'inst', refId: installment.id, amountRupees: installment.amount }))) {
      set.status = 400; return { success: false, error: 'This payment does not belong to this installment.' };
    }

    const [updated] = await db.update(feeInstallments).set({
      status: 'PAID', razorpayOrderId: razorpay_order_id, razorpayPaymentId: razorpay_payment_id, paidAt: new Date(),
    }).where(eq(feeInstallments.id, installment.id)).returning();

    await maybeCompleteFeePlan(installment.feePlanId);
    await afterFeePaid(user.id, [updated], { mode: 'ONLINE', reference: razorpay_payment_id });
    await notifyPaymentConfirmed(user.id, owned.plan!.batchId, installment.feePlanId);

    return { success: true, installment: updated };
  } catch (err: any) {
    console.error('verifyInstallmentPaymentStudent Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ── Early payoff: one combined order covering every unpaid installment on
// an EMI plan ───────────────────────────────────────────────────────────────

export async function createPayoffOrderStudent({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const owned = await loadOwnedPlan(params.id, user.id);
    if (owned.error === 'not_found') { set.status = 404; return { success: false, error: 'Fee plan not found.' }; }
    if (owned.error === 'forbidden') { set.status = 403; return { success: false, error: 'Forbidden: not your fee plan.' }; }

    const unpaid = await db.select().from(feeInstallments)
      .where(and(eq(feeInstallments.feePlanId, params.id), ne(feeInstallments.status, 'PAID')));
    if (unpaid.length === 0) { set.status = 400; return { success: false, error: 'Nothing left to pay.' }; }
    if (unpaid.length === 1) {
      // A single remaining installment is just a normal per-installment
      // payment - route it there instead of minting a second, redundant order.
      set.status = 400;
      return { success: false, error: 'Only one installment remains - pay it directly instead.' };
    }

    const combinedAmount = unpaid.reduce((sum, i) => sum + i.amount, 0);
    const order = await createOrderFor('payoff', params.id, combinedAmount);
    await db.update(feeInstallments).set({ razorpayOrderId: order.id })
      .where(inArray(feeInstallments.id, unpaid.map((i) => i.id)));

    return { success: true, order, installmentIds: unpaid.map((i) => i.id) };
  } catch (err: any) {
    console.error('createPayoffOrderStudent Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function verifyPayoffStudent({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body || {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      set.status = 400; return { success: false, error: 'Missing payment verification fields.' };
    }
    const owned = await loadOwnedPlan(params.id, user.id);
    if (owned.error === 'not_found') { set.status = 404; return { success: false, error: 'Fee plan not found.' }; }
    if (owned.error === 'forbidden') { set.status = 403; return { success: false, error: 'Forbidden: not your fee plan.' }; }

    let valid: boolean;
    try {
      valid = verifyOrderPaymentSignature({ orderId: razorpay_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature });
    } catch (err: any) {
      set.status = 500; return { success: false, error: err.message };
    }
    if (!valid) { set.status = 400; return { success: false, error: 'Payment verification failed.' }; }

    const updated = await db.update(feeInstallments).set({
      status: 'PAID', razorpayPaymentId: razorpay_payment_id, paidAt: new Date(),
    }).where(and(
      eq(feeInstallments.feePlanId, params.id),
      eq(feeInstallments.razorpayOrderId, razorpay_order_id),
      ne(feeInstallments.status, 'PAID'),
    )).returning();
    if (updated.length === 0) {
      set.status = 400; return { success: false, error: 'This payment does not match any unpaid installment on this plan. If money was debited, contact the office with the payment ID.' };
    }

    await maybeCompleteFeePlan(params.id);
    await afterFeePaid(user.id, updated, { mode: 'ONLINE', reference: razorpay_payment_id });
    await notifyPaymentConfirmed(user.id, owned.plan!.batchId, params.id);

    return { success: true, installments: updated };
  } catch (err: any) {
    console.error('verifyPayoffStudent Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
