import { db } from '../../shared/db';
import { batches, batchStudents, payments, checkoutSessions, users, students, teachers, studentPreferences } from '../../shared/schema';
import { eq, inArray } from 'drizzle-orm';
import { requireAdmin } from './bundleControllers';
import { fetchPaymentDetails, isTestModeConfigured } from './razorpay';
import { isRealPayment } from './paymentControllers';

// One-stop payload for the admin batch-review modals (both the normal
// pending-approval tab and the renewal-requests tab reuse this) — payment
// status/amount, a live-Razorpay-verified "is this actually real" signal,
// the discount/promo breakdown from the checkout that created it, every
// purchaser's contact details, and (for a renewal, or a batch that already
// has a real teacher assigned) the teacher's own contact details. Answers
// "how would admin know if it is authentic or some hack" by surfacing what
// Razorpay itself says about the payment (captured, method, matching
// amount) rather than trusting the locally-stored status column alone.
export async function getBatchPurchaseDetails({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);

    const batchRows = await db.select().from(batches).where(eq(batches.id, params.id)).limit(1);
    if (batchRows.length === 0) { set.status = 404; return { success: false, error: 'Batch not found.' }; }
    const batch = batchRows[0];

    const studentRows = await db.select({ batchId: batchStudents.batchId, studentId: batchStudents.studentId })
      .from(batchStudents).where(eq(batchStudents.batchId, batch.id));
    const studentIds = studentRows.map((r) => r.studentId);

    // Contact + "is this a real person" details for every purchaser — name,
    // email, phone, and the parent contact collected at checkout time.
    const contacts = studentIds.length > 0
      ? await db.select({
          id: users.id,
          name: users.fullName,
          email: users.email,
          phone: students.phone,
          parentName: studentPreferences.parentName,
          parentPhone: studentPreferences.parentPhone,
          city: studentPreferences.city,
        })
        .from(users)
        .leftJoin(students, eq(students.id, users.id))
        .leftJoin(studentPreferences, eq(studentPreferences.studentId, users.id))
        .where(inArray(users.id, studentIds))
      : [];

    // Teacher details — always shown once a real teacher is assigned
    // (batch.teacherId is NOT NULL even for a draft, since the auto-pool /
    // renewal-continuity logic assigns one immediately), which is exactly
    // what surfaces "the allocated teacher's details" for an
    // already-approved batch per the admin's ask.
    const [teacherRow] = await db.select({
      id: users.id, name: users.fullName, email: users.email, phone: teachers.phone,
    })
      .from(users)
      .leftJoin(teachers, eq(teachers.id, users.id))
      .where(eq(users.id, batch.teacherId))
      .limit(1);

    const paymentRows = await db.select().from(payments).where(eq(payments.batchId, batch.id));

    // Live-verified against Razorpay itself, not just the locally-stored
    // `status` column — a forged/tampered local row would still say "paid"
    // on our side, but Razorpay's own record of the payment (captured,
    // method, exact amount, tax/fee) can't be faked from the client. Best
    // effort: an old/rotated key or a genuinely test-mode payment can 404
    // here, which is reported as-is rather than treated as a hard failure.
    const paymentDetails = await Promise.all(paymentRows.map(async (p) => {
      if (!p.razorpayPaymentId) return { paymentId: p.id, verified: false, reason: 'No gateway payment id on record.' };
      try {
        const details = await fetchPaymentDetails(p.razorpayPaymentId);
        const amountMatches = Math.abs(details.amount - p.amount) < 1;
        return {
          paymentId: p.id,
          verified: true,
          testMode: isTestModeConfigured(),
          amountMatches,
          gateway: details,
        };
      } catch (err: any) {
        return { paymentId: p.id, verified: false, reason: err.message };
      }
    }));

    // The checkout session that actually created this batch — carries the
    // real rawTotal/discountTotal/promoCode breakdown ("how much paid, how
    // much discount, how much offer"). fulfilledBatchIdsJson embeds this
    // exact batch's id once fulfilled, so a text match against it is the
    // only link back (checkoutSessions has no direct batchId column, since
    // one session can fulfill several batches in a multi-item cart).
    const checkoutSessionRows = studentIds.length > 0
      ? await db.select().from(checkoutSessions)
          .where(inArray(checkoutSessions.studentId, studentIds))
      : [];
    const owningSession = checkoutSessionRows.find((s) => s.fulfilledBatchIdsJson?.includes(batch.id));

    // Renewal context — the original completed batch this one continues,
    // plus its own last payment for a side-by-side "same price as before?"
    // comparison.
    let renewalContext = null;
    if (batch.renewedFromBatchId) {
      const [original] = await db.select().from(batches).where(eq(batches.id, batch.renewedFromBatchId)).limit(1);
      if (original) {
        const originalPayments = await db.select().from(payments).where(eq(payments.batchId, original.id));
        renewalContext = {
          id: original.id,
          name: original.name,
          subject: original.subject,
          grade: original.grade,
          endDate: original.endDate,
          previousAmount: (await isRealPayment(originalPayments[0]?.razorpayPaymentId ?? null)) ? originalPayments[0]?.amount ?? null : null,
        };
      }
    }

    return {
      success: true,
      batch: { id: batch.id, name: batch.name, approved: batch.approved, renewedFromBatchId: batch.renewedFromBatchId },
      isRenewal: !!batch.renewedFromBatchId,
      renewalContext,
      teacher: teacherRow ? { id: teacherRow.id, name: teacherRow.name, email: teacherRow.email, phone: teacherRow.phone } : null,
      purchasers: contacts,
      payments: paymentRows.map((p) => ({
        id: p.id,
        amount: p.amount,
        status: p.status,
        createdAt: p.createdAt,
        paidAt: p.paidAt,
        razorpayOrderId: p.razorpayOrderId,
        razorpayPaymentId: p.razorpayPaymentId,
      })),
      paymentAuthenticity: paymentDetails,
      checkout: owningSession ? {
        rawTotal: owningSession.rawTotal,
        discountTotal: owningSession.discountTotal,
        totalAmount: owningSession.totalAmount,
        promoCode: owningSession.promoCode,
        paidByUserId: owningSession.paidByUserId,
        paidAt: owningSession.paidAt,
      } : null,
    };
  } catch (err: any) {
    console.error('getBatchPurchaseDetails Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
