import { db } from '../../shared/db';
import {
  studentRegistrations, counsellingSessionTypes, counsellingBookings,
  cohorts, batches, batchStudents, platformSettings, admins, users,
} from '../../shared/schema';
import { eq, desc, and, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { enforceRateLimit, clientIp } from '../../shared/rateLimiter';
import { provisionInvitedAccount } from '../../shared/accountProvisioning';
import { createNotification } from '../../shared/notificationHelper';
import { createOrderFor, isOrderFor, verifyOrderPaymentSignature, fetchPaymentDetails } from './razorpay';
import { parseAdmission, saveStudentProfile, AdmissionError } from './admission';
import { linkReferralOnEnrolment, normalizeReferralCode } from './referralRewards';
import { allocateFeePlan } from './feePlanControllers';
import { verifyTurnstileToken } from '../../shared/turnstile';
import { normalizeState } from '../../shared/indianStates';
import { loadFormDef, validateAnswers, answersFromBody, notifyFormSubmission } from '../../shared/formSubmissions';

async function getRegistrationFeeAmount(): Promise<number> {
  const rows = await db.select({ amount: platformSettings.registrationFeeAmount })
    .from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
  return rows[0]?.amount ?? 500;
}

async function notifyAdmins(type: string, title: string, message: string, metadata: Record<string, any>) {
  try {
    const adminRows = await db.select({ id: admins.id }).from(admins);
    for (const a of adminRows) {
      await createNotification({ userId: a.id, category: 'ENROLLMENT', type, title, message, metadata });
    }
  } catch (err) {
    console.error(`Error notifying admins (${type}):`, err);
  }
}

// ── Public: registration ─────────────────────────────────────────────────────

export async function registerPublic({ headers, body, set }: any) {
  const ip = clientIp(headers);
  const rl = await enforceRateLimit({ set, ip, routeKey: 'public-register', limit: 5, windowSeconds: 3600, extraKey: body?.email });
  if (rl.blocked) return rl.response;

  const { fullName, email, phone, grade, captchaToken, state } = body || {};
  if (!fullName || !email) {
    set.status = 400;
    return { success: false, error: 'fullName and email are required.' };
  }
  const stateResult = normalizeState(state);
  if (!stateResult.ok) {
    set.status = 400;
    return { success: false, error: stateResult.error };
  }
  const captcha = await verifyTurnstileToken(captchaToken, ip);
  if (!captcha.success) {
    set.status = 400;
    return { success: false, error: captcha.error || 'Captcha verification failed.' };
  }
  // Admin-defined form (CMS): required fields + option membership + extra answers.
  const formDef = await loadFormDef('register');
  const answers = answersFromBody(body);
  let extraAnswers: Record<string, unknown> | null = null;
  if (formDef) {
    const check = validateAnswers(formDef, answers);
    if (!check.ok) {
      set.status = 400;
      return { success: false, error: check.error };
    }
    extraAnswers = Object.keys(check.extra).length ? check.extra : null;
  }
  const normalizedEmail = String(email).trim().toLowerCase();

  const existingUser = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingUser.length > 0) {
    set.status = 400;
    return { success: false, error: 'An account with this email already exists. Try logging in instead.' };
  }

  const feeAmount = await getRegistrationFeeAmount();
  const [registration] = await db.insert(studentRegistrations).values({
    fullName, email: normalizedEmail, phone: phone || null, state: stateResult.state, grade: grade || null,
    extraAnswers,
    registrationFeeAmount: feeAmount,
  }).returning();

  notifyFormSubmission({ formKey: 'register', def: formDef, answers, submitterName: fullName, submitterEmail: normalizedEmail });

  return { success: true, registration: publicRegistration(registration) };
}

export async function getRegistrationPublic({ params, set }: any) {
  const rows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, params.registrationId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Registration not found.' };
  }
  return { success: true, registration: publicRegistration(rows[0]) };
}

// This id is the only credential on the public routes, so family details are
// write-only here: the client learns that the form was filled, not its content.
function publicRegistration(r: typeof studentRegistrations.$inferSelect) {
  return {
    id: r.id, fullName: r.fullName, email: r.email, phone: r.phone, state: r.state, grade: r.grade,
    status: r.status, registrationFeeAmount: r.registrationFeeAmount, regFeePaidAt: r.regFeePaidAt,
    selectedCohortId: r.selectedCohortId, reviewNote: r.reviewNote,
    hasAdmissionDetails: !!r.admissionDetails,
  };
}

export async function saveAdmissionDetailsPublic({ headers, params, body, set }: any) {
  const rl = await enforceRateLimit({ set, ip: clientIp(headers), routeKey: 'public-admission', limit: 20, windowSeconds: 3600 });
  if (rl.blocked) return rl.response;
  const rows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, params.registrationId)).limit(1);
  if (rows.length === 0) { set.status = 404; return { success: false, error: 'Registration not found.' }; }
  if (rows[0].status === 'APPROVED' || rows[0].status === 'REJECTED') {
    set.status = 400; return { success: false, error: 'This application has already been reviewed.' };
  }
  try {
    const admissionDetails = parseAdmission(body, { requireCore: true });
    const referralCode = normalizeReferralCode(body?.referralCode);
    const [updated] = await db.update(studentRegistrations).set({ admissionDetails, referralCode }).where(eq(studentRegistrations.id, rows[0].id)).returning();
    return { success: true, registration: publicRegistration(updated) };
  } catch (err: any) {
    set.status = err instanceof AdmissionError ? 400 : 500;
    return { success: false, error: err instanceof AdmissionError ? err.message : 'Could not save the admission form.' };
  }
}

// ── Public: career counselling ───────────────────────────────────────────────

export async function getCounsellingSessionTypesPublic() {
  const rows = await db.select().from(counsellingSessionTypes)
    .where(eq(counsellingSessionTypes.active, true))
    .orderBy(counsellingSessionTypes.name);
  return { success: true, sessionTypes: rows };
}

export async function bookCounsellingSessionPublic({ params, body, set }: any) {
  const { registrationId } = params;
  const { sessionTypeId, scheduledAt } = body || {};
  if (!sessionTypeId || !scheduledAt) {
    set.status = 400;
    return { success: false, error: 'sessionTypeId and scheduledAt are required.' };
  }
  const regRows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, registrationId)).limit(1);
  if (regRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Registration not found.' };
  }
  const stRows = await db.select().from(counsellingSessionTypes).where(eq(counsellingSessionTypes.id, sessionTypeId)).limit(1);
  if (stRows.length === 0 || !stRows[0].active) {
    set.status = 404;
    return { success: false, error: 'Session type not found.' };
  }
  const sessionType = stRows[0];
  const parsedDate = new Date(scheduledAt);
  if (Number.isNaN(parsedDate.getTime())) {
    set.status = 400;
    return { success: false, error: 'Invalid scheduledAt.' };
  }

  const [booking] = await db.insert(counsellingBookings).values({
    registrationId, sessionTypeId, scheduledAt: parsedDate,
    feeAmount: sessionType.feeAmount,
    paymentStatus: sessionType.feeAmount === 0 ? 'paid' : 'pending',
  }).returning();

  await notifyAdmins('COUNSELLING_BOOKED', 'Counselling session booked', `${regRows[0].fullName} booked a "${sessionType.name}" session.`, { bookingId: booking.id });

  return { success: true, booking };
}

export async function createCounsellingPaymentOrderPublic({ params, set }: any) {
  const rows = await db.select().from(counsellingBookings).where(eq(counsellingBookings.id, params.bookingId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Booking not found.' };
  }
  const booking = rows[0];
  if (booking.feeAmount <= 0) {
    set.status = 400;
    return { success: false, error: 'This session has no fee.' };
  }
  if (booking.paymentStatus === 'paid') {
    set.status = 400;
    return { success: false, error: 'Already paid.' };
  }
  try {
    const order = await createOrderFor('counsel', booking.id, booking.feeAmount);
    await db.update(counsellingBookings).set({ razorpayOrderId: order.id }).where(eq(counsellingBookings.id, booking.id));
    return { success: true, order };
  } catch (err: any) {
    set.status = 500;
    return { success: false, error: err.message };
  }
}

export async function verifyCounsellingPaymentPublic({ params, body, set }: any) {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    set.status = 400;
    return { success: false, error: 'Missing payment verification fields.' };
  }
  const rows = await db.select().from(counsellingBookings).where(eq(counsellingBookings.id, params.bookingId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Booking not found.' };
  }
  let valid: boolean;
  try {
    valid = verifyOrderPaymentSignature({ orderId: razorpay_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature });
  } catch (err: any) {
    set.status = 500;
    return { success: false, error: err.message };
  }
  if (!valid) {
    set.status = 400;
    return { success: false, error: 'Payment verification failed.' };
  }
  if (!(await isOrderFor({ orderId: razorpay_order_id, storedOrderId: rows[0].razorpayOrderId, purpose: 'counsel', refId: rows[0].id, amountRupees: rows[0].feeAmount }))) {
    set.status = 400;
    return { success: false, error: 'This payment does not belong to this booking.' };
  }
  const [updated] = await db.update(counsellingBookings).set({
    paymentStatus: 'paid', razorpayPaymentId: razorpay_payment_id,
  }).where(eq(counsellingBookings.id, params.bookingId)).returning();
  return { success: true, booking: updated };
}

// ── Public: registration fee payment ─────────────────────────────────────────

export async function createRegistrationFeeOrderPublic({ params, set }: any) {
  const rows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, params.registrationId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Registration not found.' };
  }
  const registration = rows[0];
  if (registration.status !== 'REGISTERED') {
    set.status = 400;
    return { success: false, error: `Cannot pay the registration fee from status ${registration.status}.` };
  }
  try {
    const order = await createOrderFor('regfee', registration.id, registration.registrationFeeAmount);
    await db.update(studentRegistrations).set({ razorpayOrderId: order.id }).where(eq(studentRegistrations.id, registration.id));
    return { success: true, order };
  } catch (err: any) {
    set.status = 500;
    return { success: false, error: err.message };
  }
}

export async function verifyRegistrationFeePublic({ params, body, set }: any) {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    set.status = 400;
    return { success: false, error: 'Missing payment verification fields.' };
  }
  const rows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, params.registrationId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Registration not found.' };
  }
  let valid: boolean;
  try {
    valid = verifyOrderPaymentSignature({ orderId: razorpay_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature });
  } catch (err: any) {
    set.status = 500;
    return { success: false, error: err.message };
  }
  if (!valid) {
    set.status = 400;
    return { success: false, error: 'Payment verification failed.' };
  }
  // Only the first confirmation moves the application forward - a repeated
  // callback must not pull an already reviewed one back to REG_FEE_PAID.
  if (rows[0].status !== 'REGISTERED') return { success: true, registration: publicRegistration(rows[0]) };
  if (!(await isOrderFor({ orderId: razorpay_order_id, storedOrderId: rows[0].razorpayOrderId, purpose: 'regfee', refId: rows[0].id, amountRupees: rows[0].registrationFeeAmount }))) {
    set.status = 400;
    return { success: false, error: 'This payment does not belong to this registration.' };
  }
  const [updated] = await db.update(studentRegistrations).set({
    status: 'REG_FEE_PAID', razorpayPaymentId: razorpay_payment_id, regFeePaidAt: new Date(),
  }).where(eq(studentRegistrations.id, params.registrationId)).returning();
  return { success: true, registration: publicRegistration(updated) };
}

// ── Public: cohort select ────────────────────────────────────────────────────

export async function getCohortsPublic() {
  const rows = await db.select({
    id: cohorts.id, name: cohorts.name, grade: cohorts.grade, subjects: cohorts.subjects,
    fee: cohorts.fee, description: cohorts.description,
  }).from(cohorts).where(eq(cohorts.isActive, true)).orderBy(cohorts.name);
  return { success: true, cohorts: rows.map((c) => ({ ...c, subjects: JSON.parse(c.subjects || '[]') })) };
}

export async function selectCohortPublic({ params, body, set }: any) {
  const { cohortId } = body || {};
  if (!cohortId) {
    set.status = 400;
    return { success: false, error: 'cohortId is required.' };
  }
  const rows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, params.registrationId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Registration not found.' };
  }
  const registration = rows[0];
  if (registration.status !== 'REG_FEE_PAID') {
    set.status = 400;
    return { success: false, error: 'Pay the registration fee before selecting a batch.' };
  }
  const cohortRows = await db.select().from(cohorts).where(and(eq(cohorts.id, cohortId), eq(cohorts.isActive, true))).limit(1);
  if (cohortRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Cohort not found.' };
  }

  const [updated] = await db.update(studentRegistrations).set({
    selectedCohortId: cohortId, status: 'PENDING_APPROVAL',
  }).where(eq(studentRegistrations.id, registration.id)).returning();

  await notifyAdmins('REGISTRATION_PENDING', 'New enrollment awaiting approval', `${registration.fullName} selected "${cohortRows[0].name}" and is awaiting approval.`, { registrationId: registration.id });

  return { success: true, registration: publicRegistration(updated) };
}

// ── Admin: direct "walk-in" student creation ─────────────────────────────────
// Admin-direct path (CLAUDE.md "Product scope - Payments"): skips
// counselling/registration-fee/approval entirely - admin picks a real batch
// and the account+enrollment+fee-plan happen in one call. Writes to the same
// student/enrollment model as the self-serve path above (provisionInvitedAccount
// + batchStudents + allocateFeePlan), just without a studentRegistrations row.

// Lightweight batch picker for the walk-in form - unlike
// getRegistrationBatchOptionsAdmin above (scoped to one registration's
// selected cohort), this lists every active batch across all cohorts since
// admin picks the cohort+batch together here in one step.
export async function getWalkinBatchOptionsAdmin({ headers, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    id: batches.id, name: batches.name, sectionName: batches.sectionName,
    maxStudents: batches.maxStudents, cohortId: batches.cohortId, cohortName: cohorts.name,
    fee: cohorts.fee,
    studentCount: sql<number>`count(${batchStudents.studentId})::int`,
  })
    .from(batches)
    .innerJoin(cohorts, eq(batches.cohortId, cohorts.id))
    .leftJoin(batchStudents, eq(batchStudents.batchId, batches.id))
    .where(and(eq(batches.isDeleted, false), eq(cohorts.isActive, true)))
    .groupBy(batches.id, cohorts.name, cohorts.fee)
    .orderBy(cohorts.name, batches.sectionName);
  return { success: true, batches: rows };
}

export async function createStudentAdmin({ headers, body, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { fullName, email, phone, state, batchId, totalAmount, installmentCount } = body || {};
  if (!fullName || !email || !batchId) {
    set.status = 400;
    return { success: false, error: 'fullName, email and batchId are required.' };
  }
  const stateResult = normalizeState(state);
  if (!stateResult.ok) {
    set.status = 400;
    return { success: false, error: stateResult.error };
  }
  const batchRows = await db.select().from(batches).where(and(eq(batches.id, batchId), eq(batches.isDeleted, false))).limit(1);
  if (batchRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Batch not found.' };
  }
  // Validate everything before the invite goes out - an account cannot be un-invited.
  let admission: ReturnType<typeof parseAdmission>;
  let referralCode: string | null;
  try {
    admission = parseAdmission(body?.admission, { requireCore: false });
    referralCode = normalizeReferralCode(body?.referralCode);
  } catch (err: any) {
    set.status = 400;
    return { success: false, error: err.message };
  }

  const provisioned = await provisionInvitedAccount({
    email,
    fullName,
    role: 'STUDENT',
    triggeredBy: user.id,
    extra: { phone: phone || null, state: stateResult.state },
  });
  if (!provisioned.ok) {
    set.status = 400;
    return { success: false, error: provisioned.error };
  }

  await saveStudentProfile(provisioned.userId, { ...admission, academicSessionId: admission.academicSessionId ?? batchRows[0].academicSessionId });
  await db.insert(batchStudents).values({ batchId, studentId: provisioned.userId }).onConflictDoNothing();
  await linkReferralOnEnrolment({ userId: provisioned.userId, fullName, email, code: referralCode });
  const feePlan = await allocateFeePlan({
    batchId,
    studentId: provisioned.userId,
    totalAmount: totalAmount !== undefined ? Number(totalAmount) : undefined,
    installmentCount: installmentCount !== undefined ? Number(installmentCount) : undefined,
    createdBy: user.id,
  });

  return { success: true, userId: provisioned.userId, feePlan };
}

// ── Admin: registration review queue ─────────────────────────────────────────

export async function getRegistrationsAdmin({ headers, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    reg: studentRegistrations, cohortName: cohorts.name,
  }).from(studentRegistrations)
    .leftJoin(cohorts, eq(studentRegistrations.selectedCohortId, cohorts.id))
    .orderBy(desc(studentRegistrations.createdAt));

  const registrations = rows.map((r) => ({ ...r.reg, cohortName: r.cohortName }));
  const counts: Record<string, number> = { REGISTERED: 0, REG_FEE_PAID: 0, PENDING_APPROVAL: 0, APPROVED: 0, REJECTED: 0 };
  for (const r of registrations) counts[r.status] = (counts[r.status] || 0) + 1;
  return { success: true, registrations, counts };
}

export async function getRegistrationBatchOptionsAdmin({ headers, params, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const regRows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, params.registrationId)).limit(1);
  if (regRows.length === 0 || !regRows[0].selectedCohortId) {
    set.status = 404;
    return { success: false, error: 'Registration has no selected cohort yet.' };
  }
  const rows = await db.select({
    id: batches.id, name: batches.name, sectionName: batches.sectionName,
    maxStudents: batches.maxStudents,
    studentCount: sql<number>`count(${batchStudents.studentId})::int`,
  })
    .from(batches)
    .leftJoin(batchStudents, eq(batchStudents.batchId, batches.id))
    .where(and(eq(batches.cohortId, regRows[0].selectedCohortId), eq(batches.isDeleted, false)))
    .groupBy(batches.id)
    .orderBy(batches.sectionName);
  return { success: true, batches: rows };
}

export async function reviewRegistrationAdmin({ headers, params, body, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { decision, reviewNote, assignedBatchId } = body || {};
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    set.status = 400;
    return { success: false, error: 'decision must be APPROVED or REJECTED.' };
  }
  const rows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, params.registrationId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Registration not found.' };
  }
  const registration = rows[0];
  if (registration.status !== 'PENDING_APPROVAL') {
    set.status = 400;
    return { success: false, error: `Cannot review a registration in status ${registration.status}.` };
  }

  if (decision === 'REJECTED') {
    const [updated] = await db.update(studentRegistrations).set({
      status: 'REJECTED', reviewNote: reviewNote || null, reviewedBy: user.id, reviewedAt: new Date(),
    }).where(eq(studentRegistrations.id, registration.id)).returning();
    return { success: true, registration: updated };
  }

  if (!assignedBatchId) {
    set.status = 400;
    return { success: false, error: 'assignedBatchId is required to approve.' };
  }
  const batchRows = await db.select().from(batches).where(and(eq(batches.id, assignedBatchId), eq(batches.cohortId, registration.selectedCohortId!))).limit(1);
  if (batchRows.length === 0) {
    set.status = 400;
    return { success: false, error: 'assignedBatchId must belong to the selected cohort.' };
  }

  const provisioned = await provisionInvitedAccount({
    email: registration.email,
    fullName: registration.fullName,
    role: 'STUDENT',
    triggeredBy: user.id,
    extra: { phone: registration.phone, state: registration.state },
  });
  if (!provisioned.ok) {
    set.status = 500;
    return { success: false, error: provisioned.error };
  }

  await saveStudentProfile(provisioned.userId, {
    ...(registration.admissionDetails ?? {}),
    academicSessionId: registration.admissionDetails?.academicSessionId ?? batchRows[0].academicSessionId,
  });
  await db.insert(batchStudents).values({ batchId: assignedBatchId, studentId: provisioned.userId }).onConflictDoNothing();
  await linkReferralOnEnrolment({ userId: provisioned.userId, fullName: registration.fullName, email: registration.email, code: registration.referralCode });
  await allocateFeePlan({ batchId: assignedBatchId, studentId: provisioned.userId, createdBy: user.id });

  const [updated] = await db.update(studentRegistrations).set({
    status: 'APPROVED', reviewNote: reviewNote || null, reviewedBy: user.id, reviewedAt: new Date(),
    assignedBatchId, createdUserId: provisioned.userId,
  }).where(eq(studentRegistrations.id, registration.id)).returning();

  return { success: true, registration: updated };
}

// ── Admin: counselling session types (CRUD) ──────────────────────────────────

export async function getCounsellingSessionTypesAdmin({ headers, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select().from(counsellingSessionTypes).orderBy(counsellingSessionTypes.name);
  return { success: true, sessionTypes: rows };
}

export async function createCounsellingSessionTypeAdmin({ headers, body, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { name, durationMinutes, feeAmount } = body || {};
  if (!name) {
    set.status = 400;
    return { success: false, error: 'name is required.' };
  }
  const [sessionType] = await db.insert(counsellingSessionTypes).values({
    name, durationMinutes: durationMinutes ?? 30, feeAmount: feeAmount ?? 0,
  }).returning();
  return { success: true, sessionType };
}

export async function updateCounsellingSessionTypeAdmin({ headers, params, body, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { name, durationMinutes, feeAmount, active } = body || {};
  const values: Record<string, any> = {};
  if (name !== undefined) values.name = name;
  if (durationMinutes !== undefined) values.durationMinutes = durationMinutes;
  if (feeAmount !== undefined) values.feeAmount = feeAmount;
  if (active !== undefined) values.active = active;
  const [updated] = await db.update(counsellingSessionTypes).set(values).where(eq(counsellingSessionTypes.id, params.id)).returning();
  if (!updated) {
    set.status = 404;
    return { success: false, error: 'Session type not found.' };
  }
  return { success: true, sessionType: updated };
}

export async function deleteCounsellingSessionTypeAdmin({ headers, params, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  try {
    await db.delete(counsellingSessionTypes).where(eq(counsellingSessionTypes.id, params.id));
    return { success: true };
  } catch (err: any) {
    set.status = 400;
    return { success: false, error: 'Cannot delete a session type with existing bookings - deactivate it instead.' };
  }
}

// ── Admin: counselling bookings ──────────────────────────────────────────────

export async function getCounsellingBookingsAdmin({ headers, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    booking: counsellingBookings,
    sessionTypeName: counsellingSessionTypes.name,
    applicantName: studentRegistrations.fullName,
    applicantEmail: studentRegistrations.email,
  }).from(counsellingBookings)
    .innerJoin(counsellingSessionTypes, eq(counsellingBookings.sessionTypeId, counsellingSessionTypes.id))
    .innerJoin(studentRegistrations, eq(counsellingBookings.registrationId, studentRegistrations.id))
    .orderBy(desc(counsellingBookings.scheduledAt));
  return {
    success: true,
    bookings: rows.map((r) => ({ ...r.booking, sessionTypeName: r.sessionTypeName, applicantName: r.applicantName, applicantEmail: r.applicantEmail })),
  };
}

export async function updateCounsellingBookingAdmin({ headers, params, body, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { status, adminNotes } = body || {};
  const values: Record<string, any> = {};
  if (status !== undefined) values.status = status;
  if (adminNotes !== undefined) values.adminNotes = adminNotes;
  const [updated] = await db.update(counsellingBookings).set(values).where(eq(counsellingBookings.id, params.id)).returning();
  if (!updated) {
    set.status = 404;
    return { success: false, error: 'Booking not found.' };
  }
  return { success: true, booking: updated };
}

// ── Student: own registration fee (for the Fees tab's "full history" view) ──
// Only the self-serve public-signup path ever creates a studentRegistrations
// row (see registerPublic above) - an admin-direct-created student has none,
// which is expected, not an error (see CLAUDE.md's "Admin-direct path").
export async function getMyRegistrationFee({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select({
      registrationFeeAmount: studentRegistrations.registrationFeeAmount,
      regFeePaidAt: studentRegistrations.regFeePaidAt,
      razorpayPaymentId: studentRegistrations.razorpayPaymentId,
      createdAt: studentRegistrations.createdAt,
    }).from(studentRegistrations).where(eq(studentRegistrations.createdUserId, user.id)).limit(1);
    return { success: true, registrationFee: rows[0] || null };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

// Same live-fetch-on-demand shape as paymentControllers.ts's
// getStudentPaymentRazorpayDetails - the registration fee's own
// razorpayPaymentId lives on studentRegistrations, not the payments table,
// so it needs its own small lookup rather than sharing that endpoint.
export async function getMyRegistrationFeeDetails({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select().from(studentRegistrations).where(eq(studentRegistrations.createdUserId, user.id)).limit(1);
    const registration = rows[0];
    if (!registration) {
      set.status = 404;
      return { success: false, error: 'No registration fee on record.' };
    }

    if (!registration.razorpayPaymentId) {
      return { success: true, hasRazorpayPayment: false };
    }

    try {
      const details = await fetchPaymentDetails(registration.razorpayPaymentId);
      return { success: true, hasRazorpayPayment: true, details };
    } catch (gatewayErr: any) {
      return {
        success: true,
        hasRazorpayPayment: true,
        gatewayUnavailable: true,
        gatewayError: gatewayErr.message,
        fallback: {
          id: registration.razorpayPaymentId,
          orderId: registration.razorpayOrderId,
          amount: registration.registrationFeeAmount,
          status: registration.regFeePaidAt ? 'paid' : 'pending',
          createdAt: registration.createdAt,
          paidAt: registration.regFeePaidAt,
        },
      };
    }
  } catch (err: any) {
    console.error('getMyRegistrationFeeDetails Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 502;
    return { success: false, error: err.message };
  }
}
