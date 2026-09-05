import { db } from '../../shared/db';
import { batches, classes, users, teachers, admins, platformSettings, teacherPayoutDetails, teacherPayments } from '../../shared/schema';
import { eq, and, gte, lte, desc, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { requireAdmin } from './bundleControllers';
import { createNotification, createBulkNotifications } from '../../shared/notificationHelper';
import { payoutRequested, payoutRejected, payoutSent } from '../../shared/email/templates/teacherPaymentNotifications';
import { invalidateCachePattern } from '../../shared/redis';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ELIGIBILITY_WINDOW_DAYS = 30;

// user@handle — handle checked against a curated list of real PSP handles
// below (not just "looks alpha") so a typo like "name@okaxsi" gets caught
// at save time instead of silently sitting in the DB until an admin tries
// to actually pay it. New/regional PSPs not on this list still pass as
// long as the handle is alphabetic — this rejects garbage, not novelty.
const VPA_SHAPE_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@([a-zA-Z][a-zA-Z0-9.\-]{1,64})$/;
// Handles for the major PSPs/banks live UPI traffic actually uses today —
// not exhaustive (India has 100+ bank handles), just enough to catch the
// overwhelmingly common case of a typo in a well-known one.
const KNOWN_VPA_HANDLES = new Set([
  // Google Pay
  'okaxis', 'okhdfcbank', 'okicici', 'oksbi', 'okbizaxis',
  // PhonePe
  'ybl', 'ibl', 'axl', 'phonepe',
  // Paytm
  'paytm',
  // Amazon Pay
  'apl', 'yapl',
  // WhatsApp Pay
  'waaxis', 'wahdfcbank', 'waicici', 'wasbi',
  // BHIM / NPCI
  'upi', 'npci',
  // Major banks direct
  'axisbank', 'axl', 'hdfcbank', 'icici', 'sbi', 'sib',
  'yesbank', 'yesbankltd', 'kotak', 'kotak811', 'rbl', 'idfcbank',
  'federal', 'indus', 'indusind', 'pnb', 'unionbank', 'unionbankofindia',
  'centralbank', 'cbin', 'boi', 'barodampay', 'cnrb', 'idbi', 'dbs',
  'jiopay', 'jio', 'freecharge', 'airtel', 'fam', 'slice', 'cred',
  'naviaxis', 'dcb', 'dcbbank', 'equitas', 'ujjivan', 'utkarsh', 'uco',
  'karb', 'csb', 'postbank',
]);

function validateVpa(vpa: string): string | null {
  const match = VPA_SHAPE_REGEX.exec(vpa);
  if (!match) return 'Enter a valid UPI ID, e.g. name@okaxis or name@paytm.';
  const handle = match[1].toLowerCase();
  if (!KNOWN_VPA_HANDLES.has(handle)) {
    return `"@${match[1]}" isn't a UPI handle we recognize — double-check for a typo (e.g. name@okaxis, name@paytm, name@ybl).`;
  }
  return null;
}

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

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

// ── Teacher: payout details (bank/UPI) ───────────────────────────────────

export async function getTeacherPayoutDetails({ headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const rows = await db.select().from(teacherPayoutDetails).where(eq(teacherPayoutDetails.teacherId, user.id)).limit(1);
    if (rows.length === 0) return { success: true, configured: false };
    return { success: true, configured: true, accountHolderName: rows[0].accountHolderName, payoutMethod: rows[0].payoutMethod, maskedDetail: rows[0].maskedDetail };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function setTeacherPayoutDetails({ body, headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const { method, accountHolderName, accountNumber, ifsc, vpa, email, contact } = body || {};
    if (!method || !accountHolderName || !email || !contact) {
      set.status = 400; return { success: false, error: 'method, accountHolderName, email, and contact are required.' };
    }

    let values: { payoutMethod: 'bank' | 'vpa'; maskedDetail: string; accountNumber: string | null; ifsc: string | null; vpa: string | null };
    if (method === 'bank') {
      if (!accountNumber || !ifsc) { set.status = 400; return { success: false, error: 'accountNumber and ifsc are required for a bank payout.' }; }
      const cleanAccountNumber = String(accountNumber).trim();
      if (!/^\d{9,18}$/.test(cleanAccountNumber)) {
        set.status = 400; return { success: false, error: 'Account number must be 9–18 digits.' };
      }
      const cleanIfsc = String(ifsc).trim().toUpperCase();
      if (!IFSC_REGEX.test(cleanIfsc)) {
        set.status = 400; return { success: false, error: 'Enter a valid IFSC code, e.g. HDFC0001234.' };
      }
      values = { payoutMethod: 'bank', maskedDetail: `Bank •••• ${cleanAccountNumber.slice(-4)}`, accountNumber: cleanAccountNumber, ifsc: cleanIfsc, vpa: null };
    } else if (method === 'vpa') {
      if (!vpa) { set.status = 400; return { success: false, error: 'vpa is required for a UPI payout.' }; }
      const cleanVpa = String(vpa).trim();
      const vpaError = validateVpa(cleanVpa);
      if (vpaError) { set.status = 400; return { success: false, error: vpaError }; }
      values = { payoutMethod: 'vpa', maskedDetail: cleanVpa, accountNumber: null, ifsc: null, vpa: cleanVpa };
    } else {
      set.status = 400; return { success: false, error: 'method must be "bank" or "vpa".' };
    }

    // Payouts are sent manually by an admin (bank transfer/UPI outside this
    // app, with a screenshot attached as proof) — no payment-gateway
    // integration here, so these are just stored directly for the admin to
    // read when it's time to pay, not sent anywhere automatically.
    await db.insert(teacherPayoutDetails).values({
      teacherId: user.id,
      accountHolderName,
      email,
      contact,
      ...values,
      updatedAt: new Date(),
    }).onConflictDoUpdate({
      target: teacherPayoutDetails.teacherId,
      set: { accountHolderName, email, contact, ...values, updatedAt: new Date() },
    });

    return { success: true, maskedDetail: values.maskedDetail };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('setTeacherPayoutDetails Error:', err);
    set.status = 400;
    return { success: false, error: err.message };
  }
}

// ── Teacher: eligibility + request + history ─────────────────────────────
//
// A batch pays out AT MOST ONCE, ever — there is no recurring monthly cycle.
// Admin creates a fresh batch for the next month rather than reusing this
// one, so `teacherPayments` never has more than one non-rejected/failed row
// per batch. The window: eligible once ELIGIBILITY_WINDOW_DAYS have elapsed
// since the batch started, AND closed the moment the batch has no more
// classes left to run (see batchHasFutureClasses) — request before the
// batch's own run finishes, or the window is gone for good.

async function batchHasFutureClasses(batchId: string): Promise<boolean> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(classes)
    .where(and(eq(classes.batchId, batchId), gte(classes.scheduledFor, new Date())));
  return (row?.count ?? 0) > 0;
}

// Terminal here means "this batch's one shot is used or in flight" —
// requested/approved/paid all block a second request; rejected/failed do
// not, so a teacher can retry after an admin rejection or a payout failure.
function isBlockingPayment(status: string): boolean {
  return status === 'requested' || status === 'approved' || status === 'paid';
}

export async function getTeacherPaymentEligibility({ headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const defaultRate = await getDefaultRate();
    // Demo batches (bundleId IS NULL) never appear here — same "isDemo is
    // just !bundleId" convention used throughout the admin batches UI.
    const myBatches = await db.select().from(batches).where(and(eq(batches.teacherId, user.id), sql`${batches.bundleId} IS NOT NULL`));

    const out = await Promise.all(myBatches.map(async (b) => {
      const periodStart = b.startDate || b.createdAt;
      const now = new Date();
      // Admin-set endDate drives this now, not a flat 30 days from start —
      // a batch can run longer or shorter than 30 days, and the withdraw
      // countdown should match the batch's own real length. Falls back to
      // the old fixed window only if endDate somehow isn't set (shouldn't
      // happen post-migration, but a batch could theoretically be created
      // through a path that skips it).
      const periodEnd = b.endDate || new Date(periodStart.getTime() + ELIGIBILITY_WINDOW_DAYS * MS_PER_DAY);
      const daysRemaining = Math.max(0, Math.ceil((periodEnd.getTime() - now.getTime()) / MS_PER_DAY));
      const batchEnded = !(await batchHasFutureClasses(b.id));

      const existingRows = await db.select().from(teacherPayments)
        .where(eq(teacherPayments.batchId, b.id))
        .orderBy(desc(teacherPayments.requestedAt)).limit(1);
      const existing = existingRows[0] || null;
      const blocking = existing && isBlockingPayment(existing.status) ? existing : null;

      return {
        batchId: b.id,
        batchName: b.name,
        rate: b.teacherPaymentRate ?? defaultRate,
        periodStart: periodStart.toISOString(),
        daysRemaining,
        batchEnded,
        // Eligible once EITHER the window has elapsed OR the batch has
        // actually finished running — whichever comes first. Previously this
        // required daysRemaining===0 AND !batchEnded, which meant a batch
        // that ran its full course (periodEnd passing at/before its last
        // class) flipped batchEnded=true at the same moment daysRemaining
        // hit 0, permanently closing the window before it ever opened —
        // there was no day on which a completed batch's payout could ever be
        // requested. A batch finishing early/on-time is exactly when its
        // payout should become requestable, not when it gets locked out.
        eligible: (daysRemaining === 0 || batchEnded) && !blocking,
        pendingRequest: blocking ? { id: blocking.id, status: blocking.status, requestedAmount: blocking.requestedAmount, requestedAt: blocking.requestedAt } : null,
      };
    }));

    return { success: true, batches: out };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function requestTeacherPayment({ params, headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const { batchId } = params;

    const batchRows = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
    if (batchRows.length === 0) { set.status = 404; return { success: false, error: 'Batch not found.' }; }
    const batch = batchRows[0];
    if (batch.teacherId !== user.id) { set.status = 403; return { success: false, error: 'Forbidden: not your batch.' }; }
    if (!batch.bundleId) { set.status = 400; return { success: false, error: 'Demo batches are not eligible for payment.' }; }

    const payoutRows = await db.select().from(teacherPayoutDetails).where(eq(teacherPayoutDetails.teacherId, user.id)).limit(1);
    if (payoutRows.length === 0) { set.status = 400; return { success: false, error: 'Add your payout details before requesting a withdrawal.' }; }

    // Same rule as getTeacherPaymentEligibility (the list endpoint this
    // button's enabled state comes from) — eligible once EITHER the window
    // has elapsed OR the batch has actually finished running, whichever
    // comes first. This used to require the window elapsed AND the batch
    // still be running, which meant a batch that ran its full course became
    // permanently unpayable the instant it ended (see that function's
    // comment for the full incident). Also now endDate-aware like the list
    // endpoint, instead of a flat 30 days from start regardless of how long
    // the batch was actually scheduled to run.
    const periodStart = batch.startDate || batch.createdAt;
    const now = new Date();
    const periodEnd = batch.endDate || new Date(periodStart.getTime() + ELIGIBILITY_WINDOW_DAYS * MS_PER_DAY);
    const windowElapsed = now.getTime() >= periodEnd.getTime();
    const batchEnded = !(await batchHasFutureClasses(batch.id));
    if (!windowElapsed && !batchEnded) {
      const daysRemaining = Math.max(0, Math.ceil((periodEnd.getTime() - now.getTime()) / MS_PER_DAY));
      set.status = 400;
      return { success: false, error: `Not yet eligible — ${daysRemaining} day(s) remaining.` };
    }

    const existingRows = await db.select().from(teacherPayments).where(eq(teacherPayments.batchId, batch.id));
    if (existingRows.some((p) => isBlockingPayment(p.status))) {
      set.status = 400;
      return { success: false, error: 'A payment for this batch has already been requested.' };
    }

    const [{ count: classesCompleted }] = await db.select({ count: sql<number>`count(*)::int` }).from(classes)
      .where(and(eq(classes.batchId, batch.id), eq(classes.status, 'COMPLETED'), gte(classes.scheduledFor, periodStart), lte(classes.scheduledFor, now)));

    const defaultRate = await getDefaultRate();
    const amount = batch.teacherPaymentRate ?? defaultRate;

    const [payment] = await db.insert(teacherPayments).values({
      teacherId: user.id,
      batchId: batch.id,
      batchName: batch.name,
      periodStart,
      periodEnd: now,
      classesCompleted,
      requestedAmount: amount,
      status: 'requested',
    }).returning();
    // getTeacherEarnings/getTeacherPaymentEligibility both cache under this
    // prefix for 5 min — without invalidating, the teacher's own Earnings
    // page kept showing "not requested" for up to 5 min right after they'd
    // just requested it.
    await invalidateCachePattern('schedule:*').catch(() => {});

    const adminRows = await db.select({ id: admins.id }).from(admins);
    await createBulkNotifications(adminRows.map((a) => a.id), {
      category: 'SYSTEM',
      type: 'TEACHER_PAYMENT_REQUESTED',
      title: 'Teacher payment request',
      message: payoutRequested(user.fullName, amount, batch.name),
      metadata: { teacherPaymentId: payment.id, batchId: batch.id },
    });

    return { success: true, payment };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('requestTeacherPayment Error:', err);
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function getMyTeacherPayments({ headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const rows = await db.select().from(teacherPayments).where(eq(teacherPayments.teacherId, user.id)).orderBy(desc(teacherPayments.requestedAt));
    // Never return the stored path directly (see storageUrl.ts / CLAUDE.md) —
    // sign a fresh URL for the proof-of-payment screenshot on every read.
    const payments = await Promise.all(rows.map(async (p) => ({ ...p, proofUrl: await signRecordingUrl(p.proofUrl) })));
    return { success: true, payments };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

async function loadOwnPayment(userId: string, paymentId: string) {
  const rows = await db.select().from(teacherPayments).where(eq(teacherPayments.id, paymentId)).limit(1);
  if (rows.length === 0) return { error: 'Payment not found.', status: 404 };
  if (rows[0].teacherId !== userId) return { error: 'Forbidden: not your payment.', status: 403 };
  return { payment: rows[0] };
}

export async function getTeacherPaymentDetail({ params, headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const { payment, error, status } = await loadOwnPayment(user.id, params.paymentId);
    if (error) { set.status = status; return { success: false, error }; }
    return { success: true, payment: { ...payment, proofUrl: await signRecordingUrl(payment!.proofUrl) } };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function getTeacherPaymentInvoice({ params, headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const { payment, error, status } = await loadOwnPayment(user.id, params.paymentId);
    if (error) { set.status = status; return { success: false, error }; }
    if (payment!.status !== 'paid') { set.status = 400; return { success: false, error: 'Invoice is only available once a payment has been paid.' }; }

    return {
      success: true,
      invoice: {
        invoiceNumber: `FLX-TP-${payment!.id.slice(0, 8).toUpperCase()}`,
        teacherName: user.fullName,
        batchName: payment!.batchName,
        periodStart: payment!.periodStart,
        periodEnd: payment!.periodEnd,
        classesCompleted: payment!.classesCompleted,
        amount: payment!.approvedAmount ?? payment!.requestedAmount,
        paidAt: payment!.paidAt,
        transactionId: payment!.transactionId,
      },
    };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

// ── Admin ──────────────────────────────────────────────────────────────

export async function getAdminTeacherPayments({ query, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const statusFilter = query?.status;
    const rows = await db.select({
      payment: teacherPayments,
      teacherName: users.fullName,
      teacherEmail: users.email,
    }).from(teacherPayments)
      .leftJoin(users, eq(teacherPayments.teacherId, users.id))
      .where(statusFilter ? eq(teacherPayments.status, statusFilter) : undefined)
      .orderBy(desc(teacherPayments.requestedAt));

    const payments = await Promise.all(rows.map(async (r) => ({
      ...r.payment,
      teacherName: r.teacherName,
      teacherEmail: r.teacherEmail,
      proofUrl: await signRecordingUrl(r.payment.proofUrl),
    })));
    return { success: true, payments };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function getAdminTeacherPaymentReport({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(teacherPayments).where(eq(teacherPayments.id, params.paymentId)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Payment not found.' }; }
    const payment = rows[0];

    const classRows = payment.batchId
      ? await db.select({ id: classes.id, title: classes.title, scheduledFor: classes.scheduledFor, duration: classes.duration, status: classes.status })
          .from(classes)
          .where(and(eq(classes.batchId, payment.batchId), gte(classes.scheduledFor, payment.periodStart), lte(classes.scheduledFor, payment.periodEnd)))
          .orderBy(desc(classes.scheduledFor))
      : [];

    return { success: true, payment: { ...payment, proofUrl: await signRecordingUrl(payment.proofUrl) }, classes: classRows };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function updateAdminTeacherPayment({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const rows = await db.select().from(teacherPayments).where(eq(teacherPayments.id, params.paymentId)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Payment not found.' }; }
    const existing = rows[0];
    if (existing.status !== 'requested' && existing.status !== 'approved') {
      set.status = 400; return { success: false, error: `Cannot edit a payment in "${existing.status}" status.` };
    }

    const values: Record<string, any> = {};
    if (body.approvedAmount !== undefined) {
      const amt = Number(body.approvedAmount);
      if (!Number.isFinite(amt) || amt <= 0) { set.status = 400; return { success: false, error: 'approvedAmount must be a positive number.' }; }
      values.approvedAmount = Math.round(amt);
    }
    if (body.adminNotes !== undefined) values.adminNotes = body.adminNotes ? String(body.adminNotes) : null;
    if (body.approve) {
      values.status = 'approved';
      values.decidedAt = new Date();
      values.decidedBy = admin.id;
    }

    const [updated] = await db.update(teacherPayments).set(values).where(eq(teacherPayments.id, params.paymentId)).returning();
    await invalidateCachePattern('schedule:*').catch(() => {});
    return { success: true, payment: updated };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('updateAdminTeacherPayment Error:', err);
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function rejectAdminTeacherPayment({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const rows = await db.select().from(teacherPayments).where(eq(teacherPayments.id, params.paymentId)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Payment not found.' }; }
    const existing = rows[0];
    if (existing.status === 'paid') { set.status = 400; return { success: false, error: 'Cannot reject an already-paid payment.' }; }

    const reason = body?.reason ? String(body.reason) : 'Rejected by admin.';
    const [updated] = await db.update(teacherPayments).set({
      status: 'rejected', rejectionReason: reason, decidedAt: new Date(), decidedBy: admin.id,
    }).where(eq(teacherPayments.id, params.paymentId)).returning();
    await invalidateCachePattern('schedule:*').catch(() => {});

    await createNotification({
      userId: existing.teacherId,
      category: 'SYSTEM',
      type: 'TEACHER_PAYMENT_REJECTED',
      title: 'Payment request rejected',
      message: payoutRejected(existing.batchName, reason),
      metadata: { teacherPaymentId: existing.id },
      email: true,
    });

    return { success: true, payment: updated };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

// Admin needs the teacher's real (unmasked) payout details to actually send
// the money manually — every other read of this table only ever sees
// maskedDetail. Scoped by paymentId (not a bare teacherId lookup) so an
// admin can only pull this while genuinely handling that payment.
export async function getAdminPaymentPayoutDetails({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const paymentRows = await db.select({ teacherId: teacherPayments.teacherId }).from(teacherPayments).where(eq(teacherPayments.id, params.paymentId)).limit(1);
    if (paymentRows.length === 0) { set.status = 404; return { success: false, error: 'Payment not found.' }; }

    const rows = await db.select().from(teacherPayoutDetails).where(eq(teacherPayoutDetails.teacherId, paymentRows[0].teacherId)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'This teacher has not set up payout details yet.' }; }
    return { success: true, details: rows[0] };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

const PROOF_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.pdf']);

export async function generateTeacherPaymentProofUploadUrl({ body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const { fileName } = body || {};
    if (!fileName) { set.status = 400; return { success: false, error: 'fileName is required.' }; }
    const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
    if (!PROOF_EXTENSIONS.has(ext)) {
      set.status = 400; return { success: false, error: 'Unsupported file type. Allowed: PNG, JPG, WEBP, PDF.' };
    }
    const uploadData = await generateUploadUrl(fileName, 'payment-proofs');
    if (!uploadData) { set.status = 500; return { success: false, error: 'Failed to generate upload URL' }; }
    return { success: true, uploadUrl: uploadData.signedUrl, path: uploadData.path };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

// Payouts are manual — an admin transfers the money themselves (bank/UPI,
// outside this app) and this just records that it happened: who marked it
// paid, when, and a screenshot as proof. No payment-gateway call here.
export async function payAdminTeacherPayment({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const rows = await db.select().from(teacherPayments).where(eq(teacherPayments.id, params.paymentId)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Payment not found.' }; }
    const payment = rows[0];
    // 'failed' included so a real payment stuck in that state from the old
    // Razorpay-integration era can still be finalized manually instead of
    // being permanently stranded.
    if (payment.status !== 'approved' && payment.status !== 'failed') {
      set.status = 400; return { success: false, error: 'Only an approved (or previously failed) payment can be marked paid.' };
    }

    const { proofUrl, transactionId, notes } = body || {};
    if (!proofUrl) { set.status = 400; return { success: false, error: 'proofUrl (a screenshot/receipt of the transfer) is required.' }; }
    if (!transactionId || !String(transactionId).trim()) { set.status = 400; return { success: false, error: 'transactionId (the bank/UPI reference for this transfer) is required.' }; }

    const payoutRows = await db.select().from(teacherPayoutDetails).where(eq(teacherPayoutDetails.teacherId, payment.teacherId)).limit(1);
    if (payoutRows.length === 0) { set.status = 400; return { success: false, error: 'This teacher has not set up payout details yet.' }; }

    const amount = payment.approvedAmount ?? payment.requestedAmount;
    // Appended rather than overwritten — approval notes and payment notes
    // can both exist and both matter (e.g. "reduced for 2 missed classes"
    // at approval time, "paid via UPI, ref #123" at payment time).
    const combinedNotes = [payment.adminNotes, notes ? String(notes) : null].filter(Boolean).join('\n');

    const [updated] = await db.update(teacherPayments).set({
      status: 'paid',
      paidAt: new Date(),
      proofUrl: String(proofUrl),
      transactionId: String(transactionId).trim(),
      rejectionReason: null,
      adminNotes: combinedNotes || null,
      decidedAt: payment.decidedAt ?? new Date(),
      decidedBy: payment.decidedBy ?? admin.id,
    }).where(eq(teacherPayments.id, payment.id)).returning();
    await invalidateCachePattern('schedule:*').catch(() => {});

    await createNotification({
      userId: payment.teacherId,
      category: 'SYSTEM',
      type: 'TEACHER_PAYMENT_PAID',
      title: 'Payment sent!',
      message: payoutSent(amount, payment.batchName),
      metadata: { teacherPaymentId: payment.id },
      email: true,
    });

    return { success: true, payment: { ...updated, proofUrl: await signRecordingUrl(updated.proofUrl) } };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('payAdminTeacherPayment Error:', err);
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function setBatchTeacherPaymentRate({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rate = body?.rate === null ? null : Number(body?.rate);
    if (rate !== null && (!Number.isFinite(rate) || rate < 0)) {
      set.status = 400; return { success: false, error: 'rate must be a non-negative number or null.' };
    }
    const [updated] = await db.update(batches).set({ teacherPaymentRate: rate }).where(eq(batches.id, params.id)).returning();
    if (!updated) { set.status = 404; return { success: false, error: 'Batch not found.' }; }
    await invalidateCachePattern('schedule:*').catch(() => {});
    return { success: true, batch: updated };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}
