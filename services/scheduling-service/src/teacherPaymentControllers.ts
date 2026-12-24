import { db } from '../../shared/db';
import { batches, classes, users, teacherPayoutDetails, teacherPayments } from '../../shared/schema';
import { eq, and, gte, lte, desc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { requireAdmin } from './authHelpers';
import { createNotification } from '../../shared/notificationHelper';
import { payoutRejected, payoutSent } from '../../shared/email/templates/teacherPaymentNotifications';
import { invalidateCachePattern } from '../../shared/redis';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';

// user@handle - handle checked against a curated list of real PSP handles
// below (not just "looks alpha") so a typo like "name@okaxsi" gets caught
// at save time instead of silently sitting in the DB until an admin tries
// to actually pay it. New/regional PSPs not on this list still pass as
// long as the handle is alphabetic - this rejects garbage, not novelty.
const VPA_SHAPE_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@([a-zA-Z][a-zA-Z0-9.\-]{1,64})$/;
// Handles for the major PSPs/banks live UPI traffic actually uses today -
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
    return `"@${match[1]}" isn't a UPI handle we recognize - double-check for a typo (e.g. name@okaxis, name@paytm, name@ybl).`;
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

// ── Teacher: payout details (bank/UPI) ───────────────────────────────────

export async function getTeacherPayoutDetails({ headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const rows = await db.select().from(teacherPayoutDetails).where(eq(teacherPayoutDetails.teacherId, user.id)).limit(1);
    if (rows.length === 0) return { success: true, configured: false };
    return { success: true, configured: true, accountHolderName: rows[0].accountHolderName, payoutMethod: rows[0].payoutMethod, maskedDetail: rows[0].maskedDetail, bankName: rows[0].bankName, branchName: rows[0].branchName, accountType: rows[0].accountType, hasPan: !!rows[0].panNumber };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function setTeacherPayoutDetails({ body, headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const { method, accountHolderName, accountNumber, ifsc, vpa, email, contact, bankName, branchName, accountType, panNumber } = body || {};
    if (!method || !accountHolderName || !email || !contact) {
      set.status = 400; return { success: false, error: 'method, accountHolderName, email, and contact are required.' };
    }

    let values: { payoutMethod: 'bank' | 'vpa'; maskedDetail: string; accountNumber: string | null; ifsc: string | null; vpa: string | null };
    if (method === 'bank') {
      if (!accountNumber || !ifsc) { set.status = 400; return { success: false, error: 'accountNumber and ifsc are required for a bank payout.' }; }
      const cleanAccountNumber = String(accountNumber).trim();
      if (!/^\d{9,18}$/.test(cleanAccountNumber)) {
        set.status = 400; return { success: false, error: 'Account number must be 9-18 digits.' };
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

    if (accountType && !['savings', 'current'].includes(accountType)) { set.status = 400; return { success: false, error: 'Account type must be savings or current.' }; }
    const pan = panNumber ? String(panNumber).trim().toUpperCase() : null;
    if (pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) { set.status = 400; return { success: false, error: 'Enter a valid PAN, e.g. ABCDE1234F.' }; }
    const clean = (v: unknown) => (v ? String(v).trim().slice(0, 100) || null : null);
    const extra = {
      bankName: method === 'bank' ? clean(bankName) : null, branchName: method === 'bank' ? clean(branchName) : null, accountType: method === 'bank' ? accountType || null : null,
      // PAN is never sent back to the browser, so a blank field means "unchanged".
      ...(pan ? { panNumber: pan } : {}),
    };

    // Payouts are sent manually by an admin (bank transfer/UPI outside this
    // app, with a screenshot attached as proof) - no payment-gateway
    // integration here, so these are just stored directly for the admin to
    // read when it's time to pay, not sent anywhere automatically.
    await db.insert(teacherPayoutDetails).values({
      teacherId: user.id,
      accountHolderName,
      email,
      contact,
      ...values,
      ...extra,
      updatedAt: new Date(),
    }).onConflictDoUpdate({
      target: teacherPayoutDetails.teacherId,
      set: { accountHolderName, email, contact, ...values, ...extra, updatedAt: new Date() },
    });

    return { success: true, maskedDetail: values.maskedDetail };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('setTeacherPayoutDetails Error:', err);
    set.status = 400;
    return { success: false, error: err.message };
  }
}

// ── Teacher: legacy payment history (read-only) ──────────────────────────
//
// The request/approve/reject cycle was retired when payroll runs replaced it
// (see payrollControllers.ts). Existing teacher_payments rows are financial
// records: teachers can still read them, and admin can still settle any
// in-flight requested/approved row below.

export async function getMyTeacherPayments({ headers, set }: any) {
  try {
    const user = await requireTeacher(headers);
    const rows = await db.select().from(teacherPayments).where(eq(teacherPayments.teacherId, user.id)).orderBy(desc(teacherPayments.requestedAt));
    // Never return the stored path directly (see storageUrl.ts / CLAUDE.md) -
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
        invoiceNumber: `TP-${payment!.id.slice(0, 8).toUpperCase()}`,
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
// the money manually - every other read of this table only ever sees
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

// Payouts are manual - an admin transfers the money themselves (bank/UPI,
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
    // Appended rather than overwritten - approval notes and payment notes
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
