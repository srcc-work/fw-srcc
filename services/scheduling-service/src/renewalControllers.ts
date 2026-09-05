import { db } from '../../shared/db';
import { batches, batchStudents, bundles, checkoutSessions, payments, studentPreferences, studentRequests, users, students, parents } from '../../shared/schema';
import { eq, and, count } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { createBulkNotifications, notifyStudentAndParents } from '../../shared/notificationHelper';
import { createOrder, verifyOrderPaymentSignature } from './razorpay';
import { applyBundleDiscount } from './bundleControllers';
import {
  SIZE_TO_MAX_STUDENTS,
  getBatchCompletionMap,
  resolveActingStudentId,
  applyConfirmedProfileFields,
  getAdminIds,
} from './preferenceControllers';

// Renewal always continues the exact size the original batch actually ran
// at — maxStudents is the batch's own persisted value, so this is a plain
// reverse lookup rather than trusting anything the client could send.
const SIZE_LABELS: Record<number, string> = Object.fromEntries(
  Object.entries(SIZE_TO_MAX_STUDENTS).map(([size, max]) => [max, size]),
);

// Shared eligibility gate for both the eligibility-check GET and the
// checkout POST — re-derived server-side both times rather than trusting a
// client-supplied "yes I'm eligible" flag, same reasoning as
// resolveCartItems for the normal purchase flow.
async function loadRenewableBatch(batchId: string, studentId: string) {
  const rows = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
  if (rows.length === 0) return { error: 'Batch not found.', status: 404 } as const;
  const batch = rows[0];
  if (!batch.bundleId) return { error: 'Demo batches cannot be renewed.', status: 400 } as const;

  const enrolled = await db.select().from(batchStudents)
    .where(and(eq(batchStudents.batchId, batchId), eq(batchStudents.studentId, studentId))).limit(1);
  if (enrolled.length === 0) return { error: 'You are not enrolled in this batch.', status: 403 } as const;

  const completionMap = await getBatchCompletionMap([batchId]);
  if (!completionMap.get(batchId)) return { error: 'This batch has not finished yet.', status: 400 } as const;

  if (batch.renewalStatus === 'requested') return { error: 'A renewal request for this batch is already pending admin review.', status: 409 } as const;
  if (batch.renewalStatus === 'approved') return { error: 'This batch has already been renewed.', status: 409 } as const;

  return { batch } as const;
}

// GET /student/batches/:id/renewal-eligibility — powers the Renew button's
// summary screen (course/teacher/price, all read-only) before checkout.
export async function getRenewalEligibility({ params, query, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const studentId = await resolveActingStudentId(user, query?.childId);

    const resolved = await loadRenewableBatch(params.id, studentId);
    if ('error' in resolved) { set.status = resolved.status; return { success: false, error: resolved.error }; }
    const { batch } = resolved;

    const [bundleRow] = await db.select().from(bundles).where(eq(bundles.id, batch.bundleId!)).limit(1);
    if (!bundleRow) { set.status = 404; return { success: false, error: 'The original course package no longer exists — contact support.' }; }
    const [teacherRow] = await db.select({ name: users.fullName }).from(users).where(eq(users.id, batch.teacherId)).limit(1);

    const size = SIZE_LABELS[batch.maxStudents] || 'solo';
    const pricingBySize = bundleRow.pricingBySize ? JSON.parse(bundleRow.pricingBySize) : null;
    const baseAmount = pricingBySize?.[size] ?? bundleRow.monthlyPrice;
    const price = applyBundleDiscount(baseAmount, bundleRow.discountType, bundleRow.discountValue);

    return {
      success: true,
      batch: { id: batch.id, name: batch.name, subject: batch.subject, grade: batch.grade, endDate: batch.endDate, teacherName: teacherRow?.name || 'Unknown' },
      bundle: { id: bundleRow.id, name: bundleRow.name },
      size,
      price,
    };
  } catch (err: any) {
    console.error('getRenewalEligibility Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// POST /student/batches/:id/renew-checkout — phase 1 of renewal payment,
// mirrors createCheckoutSession but scoped to exactly one item (the same
// bundle/size the original batch ran) and tagged with renewFromBatchId so
// verifyRenewalPayment below knows this is a continuation, not a fresh pool
// purchase. No promo codes here on purpose — a renewal is a continuity
// repurchase at the same price the student already agreed to, not a fresh
// promo-eligible sale.
export async function createRenewalCheckout({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { childId, profile } = body || {};
    const studentId = await resolveActingStudentId(user, childId);
    const isParentPaying = user.roles.includes('PARENT') && studentId !== user.id;

    const resolved = await loadRenewableBatch(params.id, studentId);
    if ('error' in resolved) { set.status = resolved.status; return { success: false, error: resolved.error }; }
    const { batch } = resolved;

    const [bundleRow] = await db.select().from(bundles).where(eq(bundles.id, batch.bundleId!)).limit(1);
    if (!bundleRow) { set.status = 404; return { success: false, error: 'The original course package no longer exists — contact support.' }; }

    const size = SIZE_LABELS[batch.maxStudents] || 'solo';
    const pricingBySize = bundleRow.pricingBySize ? JSON.parse(bundleRow.pricingBySize) : null;
    const baseAmount = pricingBySize?.[size] ?? bundleRow.monthlyPrice;
    const totalAmount = applyBundleDiscount(baseAmount, bundleRow.discountType, bundleRow.discountValue);
    if (totalAmount <= 0) { set.status = 400; return { success: false, error: 'Invalid renewal amount.' }; }

    const [session] = await db.insert(checkoutSessions).values({
      studentId,
      itemsJson: JSON.stringify([{ bundleId: bundleRow.id, batchSizePreference: size, renewFromBatchId: batch.id }]),
      profileJson: profile ? JSON.stringify(profile) : null,
      rawTotal: totalAmount,
      discountTotal: 0,
      totalAmount,
      paidByUserId: isParentPaying ? user.id : null,
    }).returning();

    const payerPhoneRow = isParentPaying
      ? await db.select({ phone: parents.phone }).from(parents).where(eq(parents.id, user.id)).limit(1)
      : await db.select({ phone: students.phone }).from(students).where(eq(students.id, studentId)).limit(1);

    let order;
    try {
      order = await createOrder({
        amountRupees: totalAmount,
        receipt: session.id,
        notes: { checkoutSessionId: session.id, studentId, renewFromBatchId: batch.id },
      });
    } catch (err: any) {
      await db.update(checkoutSessions).set({ status: 'failed' }).where(eq(checkoutSessions.id, session.id));
      console.error('[Razorpay] Renewal order creation failed:', err);
      set.status = 502;
      return { success: false, error: `Could not start payment: ${err.message}` };
    }

    await db.update(checkoutSessions).set({ razorpayOrderId: order.id }).where(eq(checkoutSessions.id, session.id));

    return {
      success: true,
      checkoutSessionId: session.id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      totalAmount,
      customer: {
        name: user.fullName || 'Flextudy Student',
        email: user.email,
        contact: payerPhoneRow[0]?.phone || undefined,
      },
      description: `Renewal: ${batch.name}`,
    };
  } catch (err: any) {
    console.error('createRenewalCheckout Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// POST /student/batches/verify-renewal-payment — phase 2, only place a
// renewal batch actually gets created. Mirrors verifyCheckoutPayment's
// verify -> fulfill -> notify shape, but scoped to a single renewal item and
// pooling only against OTHER pending renewals of the SAME original batch
// (a classmate renewing around the same time keeps their same new batch
// together), never a stranger's unrelated purchase.
export async function verifyRenewalPayment({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const {
      checkoutSessionId,
      razorpay_payment_id: paymentId,
      razorpay_order_id: orderId,
      razorpay_signature: signature,
    } = body;

    if (!checkoutSessionId || !paymentId || !orderId || !signature) {
      set.status = 400; return { success: false, error: 'Missing payment verification fields.' };
    }

    const sessionRows = await db.select().from(checkoutSessions).where(eq(checkoutSessions.id, checkoutSessionId)).limit(1);
    if (sessionRows.length === 0) { set.status = 404; return { success: false, error: 'Checkout session not found.' }; }
    const session = sessionRows[0];
    if (session.studentId !== user.id && session.paidByUserId !== user.id) {
      set.status = 403; return { success: false, error: 'This checkout session does not belong to you.' };
    }
    const studentId = session.studentId;

    if (session.status === 'paid' && session.fulfilledBatchIdsJson) {
      return { success: true, results: JSON.parse(session.fulfilledBatchIdsJson), alreadyProcessed: true };
    }

    let validSignature = false;
    try {
      validSignature = verifyOrderPaymentSignature({ orderId, paymentId, signature });
    } catch (err: any) {
      set.status = 500; return { success: false, error: err.message };
    }
    if (!validSignature || orderId !== session.razorpayOrderId) {
      await db.update(checkoutSessions).set({ status: 'failed' }).where(eq(checkoutSessions.id, session.id));
      set.status = 400; return { success: false, error: 'Payment verification failed — this does not look like a genuine Razorpay callback.' };
    }

    if (session.profileJson) {
      try { await applyConfirmedProfileFields(studentId, JSON.parse(session.profileJson)); }
      catch (e) { console.warn('[Renewal] Failed to apply confirmed profile fields:', session.id, e); }
    }

    const items: { bundleId: string; batchSizePreference: any; renewFromBatchId?: string }[] = JSON.parse(session.itemsJson);
    const item = items[0];
    if (!item?.renewFromBatchId) {
      console.error('[Renewal] Checkout session has no renewFromBatchId:', session.id);
      set.status = 500; return { success: false, error: 'This does not look like a renewal checkout session.' };
    }

    const originalRows = await db.select().from(batches).where(eq(batches.id, item.renewFromBatchId)).limit(1);
    if (originalRows.length === 0) {
      console.error('[Renewal] Payment confirmed but original batch is gone:', session.id, item.renewFromBatchId);
      set.status = 500;
      return { success: false, error: `Payment succeeded but we couldn't finish your renewal. Contact support with reference ${session.id}.` };
    }
    const original = originalRows[0];

    const bundleRows = await db.select().from(bundles).where(eq(bundles.id, item.bundleId)).limit(1);
    const bundle = bundleRows[0];
    const amount = session.totalAmount;

    const draftBatches = await db.select().from(batches)
      .where(and(eq(batches.renewedFromBatchId, original.id), eq(batches.isRejected, false)));
    let targetBatch: typeof draftBatches[number] | null = null;
    for (const b of draftBatches) {
      const countRows = await db.select({ cnt: count() }).from(batchStudents).where(eq(batchStudents.batchId, b.id));
      if (Number(countRows[0]?.cnt || 0) < b.maxStudents) { targetBatch = b; break; }
    }

    if (!targetBatch) {
      const [newBatch] = await db.insert(batches).values({
        teacherId: original.teacherId,
        bundleId: original.bundleId,
        subject: original.subject,
        grade: original.grade,
        name: `${original.name} — renewal — ${Date.now().toString(36)}`,
        availability: '{}',
        monthlyPrice: amount,
        maxStudents: original.maxStudents,
        approved: false,
        recordingEnabled: original.recordingEnabled,
        recordingExpiryDays: original.recordingExpiryDays,
        recordingMode: original.recordingMode,
        whiteboardMode: original.whiteboardMode,
        parentsCanJoin: original.parentsCanJoin,
        studentCamEnabled: original.studentCamEnabled,
        studentMicEnabled: original.studentMicEnabled,
        studentScreenshareEnabled: original.studentScreenshareEnabled,
        renewedFromBatchId: original.id,
      }).returning();
      targetBatch = newBatch;
    }

    await db.insert(batchStudents).values({ batchId: targetBatch.id, studentId }).onConflictDoNothing();
    await db.insert(payments).values({
      batchId: targetBatch.id, studentId, amount, status: 'paid',
      razorpayOrderId: orderId, razorpayPaymentId: paymentId, paidAt: new Date(),
    }).onConflictDoNothing();

    const bundleSubjects: string[] = bundle?.subjects ? JSON.parse(bundle.subjects) : [original.subject];
    const bundleGrades: string[] = bundle?.grades ? JSON.parse(bundle.grades) : [original.grade];

    let pref = (await db.select().from(studentPreferences).where(eq(studentPreferences.studentId, studentId)).limit(1))[0];
    if (!pref) {
      pref = (await db.insert(studentPreferences).values({ studentId, grade: bundleGrades[0] || original.grade }).returning())[0];
    }

    // There's a real DB-level unique constraint on (studentId, bundleId) —
    // a student can only ever have one studentRequests row per bundle, which
    // a plain insert violates the second time the SAME bundle is renewed
    // (confirmed via QA: a second renewal cycle 500'd on a duplicate-key
    // error). Upsert instead: point the existing row at this renewal's new
    // batch rather than trying to insert a second one.
    const [request] = await db.insert(studentRequests).values({
      studentId,
      preferenceId: pref.id,
      requestType: 'batch',
      status: 'assigned',
      grade: bundleGrades[0] || pref.grade || original.grade,
      subjects: JSON.stringify(bundleSubjects),
      bundleId: item.bundleId,
      batchSizePreference: item.batchSizePreference,
      assignedBatchId: targetBatch.id,
    }).onConflictDoUpdate({
      target: [studentRequests.studentId, studentRequests.bundleId],
      set: {
        status: 'assigned',
        grade: bundleGrades[0] || pref.grade || original.grade,
        subjects: JSON.stringify(bundleSubjects),
        batchSizePreference: item.batchSizePreference,
        assignedBatchId: targetBatch.id,
        updatedAt: new Date(),
      },
    }).returning();

    await db.update(batches).set({ renewalStatus: 'requested', updatedAt: new Date() }).where(eq(batches.id, original.id));

    const results = [{ bundleId: item.bundleId, batchId: targetBatch.id, amount, requestId: request.id, bundleName: bundle?.name || original.name }];

    await db.update(checkoutSessions).set({
      status: 'paid',
      razorpayPaymentId: paymentId,
      fulfilledBatchIdsJson: JSON.stringify(results),
      paidAt: new Date(),
    }).where(eq(checkoutSessions.id, session.id));

    try {
      const adminIds = await getAdminIds();
      const purchaserLabel = session.paidByUserId ? `${user.fullName || user.email} (parent)` : (user.fullName || user.email);
      await createBulkNotifications(adminIds, {
        category: 'ENROLLMENT',
        type: 'RENEWAL_REQUESTED',
        title: 'Batch renewal requested',
        message: `${purchaserLabel} renewed "${original.name}" — pending your review.`,
        metadata: { studentId, originalBatchId: original.id, batchId: targetBatch.id, requestId: request.id },
        email: true,
      });
    } catch (e) { console.warn('[Notify] Failed to notify admins of renewal:', e); }

    try {
      const [studentRow] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, studentId)).limit(1);
      const studentName = studentRow?.fullName || 'Your child';
      await notifyStudentAndParents(studentId, {
        category: 'ENROLLMENT',
        type: 'RENEWAL_PURCHASED',
        studentMessage: `Your renewal of "${original.name}" was successful — an admin will confirm your continued batch shortly.`,
        parentMessage: `${studentName}'s renewal of "${original.name}" was successful — an admin will confirm the continued batch shortly.`,
        title: 'Renewal successful — thank you for continuing with us!',
        metadata: { studentId, originalBatchId: original.id, batchId: targetBatch.id },
        email: true,
      });
    } catch (e) { console.warn('[Notify] Failed to notify student/parents of renewal:', e); }

    return { success: true, results };
  } catch (err: any) {
    console.error('verifyRenewalPayment Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
