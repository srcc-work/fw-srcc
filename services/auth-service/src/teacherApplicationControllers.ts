import { db } from '../../shared/db';
import { teacherApplications, admins, users } from '../../shared/schema';
import { eq, desc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';
import { enforceRateLimit, clientIp } from '../../shared/rateLimiter';
import { provisionInvitedAccount } from '../../shared/accountProvisioning';
import { createNotification } from '../../shared/notificationHelper';
import { verifyTurnstileToken } from '../../shared/turnstile';
import { normalizeState } from '../../shared/indianStates';
import { loadFormDef, validateAnswers, answersFromBody, notifyFormSubmission } from '../../shared/formSubmissions';

const RESUME_EXTENSIONS: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function validateResumeName(fileName: string): { ok: true } | { ok: false; error: string } {
  const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  if (!RESUME_EXTENSIONS[ext]) {
    return { ok: false, error: 'Unsupported file type. Allowed: PDF, DOC, DOCX.' };
  }
  return { ok: true };
}

// ── Public: no auth, candidate hasn't got an account yet ────────────────────

export async function generateTeacherApplicationUploadUrl({ headers, body, set }: any) {
  const ip = clientIp(headers);
  const rl = await enforceRateLimit({ set, ip, routeKey: 'teacher-app-upload-url', limit: 10, windowSeconds: 600 });
  if (rl.blocked) return rl.response;

  const { fileName } = body || {};
  if (!fileName) {
    set.status = 400;
    return { success: false, error: 'fileName is required.' };
  }
  const check = validateResumeName(fileName);
  if (!check.ok) {
    set.status = 400;
    return { success: false, error: check.error };
  }
  const uploadData = await generateUploadUrl(fileName, 'teacher-applications');
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL' };
  }
  return { success: true, uploadUrl: uploadData.signedUrl, path: uploadData.path };
}

export async function submitTeacherApplication({ headers, body, set }: any) {
  const ip = clientIp(headers);
  const rl = await enforceRateLimit({ set, ip, routeKey: 'teacher-app-submit', limit: 5, windowSeconds: 3600, extraKey: body?.email });
  if (rl.blocked) return rl.response;

  const { fullName, email, phone, qualification, yearsExperience, subjects, preferredMode, availability, resumePath, captchaToken, state } = body || {};
  if (!fullName || !email || !qualification) {
    set.status = 400;
    return { success: false, error: 'fullName, email, and qualification are required.' };
  }
  const captcha = await verifyTurnstileToken(captchaToken, ip);
  if (!captcha.success) {
    set.status = 400;
    return { success: false, error: captcha.error || 'Captcha verification failed.' };
  }
  const stateResult = normalizeState(state);
  if (!stateResult.ok) {
    set.status = 400;
    return { success: false, error: stateResult.error };
  }
  // Admin-defined form (CMS): required fields + option membership + extra
  // answers. No definition row = legacy checks above only.
  const formDef = await loadFormDef('apply');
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

  // Reject at submit time, not at admin-approval time - approving an
  // application only to hit provisionInvitedAccount's "already exists"
  // error wastes the reviewer's time on an application that could never
  // have gone anywhere.
  const existingUser = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingUser.length > 0) {
    set.status = 400;
    return { success: false, error: 'An account with this email already exists. Try logging in instead.' };
  }

  // Also block re-submitting while an earlier application from the same
  // email is still open - the users-table check above only catches an
  // email that's already a real account, not a duplicate application that
  // hasn't been reviewed yet. A REJECTED application is allowed to re-apply.
  const existingApplication = await db.select({ id: teacherApplications.id, status: teacherApplications.status })
    .from(teacherApplications).where(eq(teacherApplications.email, normalizedEmail)).orderBy(desc(teacherApplications.createdAt)).limit(1);
  if (existingApplication.length > 0 && existingApplication[0].status !== 'REJECTED') {
    set.status = 400;
    return { success: false, error: 'An application with this email is already under review.' };
  }

  const [application] = await db.insert(teacherApplications).values({
    fullName,
    email: normalizedEmail,
    phone: phone || null,
    qualification,
    yearsExperience: yearsExperience ?? null,
    subjects: subjects ? JSON.stringify(subjects) : null,
    preferredMode: preferredMode || null,
    availability: availability || null,
    state: stateResult.state,
    extraAnswers,
    resumePath: resumePath || null,
  }).returning();

  notifyFormSubmission({ formKey: 'apply', def: formDef, answers, submitterName: fullName, submitterEmail: normalizedEmail });

  try {
    const adminRows = await db.select({ id: admins.id }).from(admins);
    for (const a of adminRows) {
      await createNotification({
        userId: a.id,
        category: 'SYSTEM',
        type: 'NEW_TEACHER_APPLICATION',
        title: 'New Teacher Application',
        message: `${fullName} applied to teach (${qualification}).`,
        metadata: { applicationId: application.id, action: 'OPEN_APPLICATION' },
      });
    }
  } catch (err) {
    console.error('Error notifying admins of new teacher application:', err);
  }

  return { success: true, application };
}

// ── Admin: create on a candidate's behalf ────────────────────────────────────
// Same insert shape as the public submitTeacherApplication above, for a
// phone/email lead the admin is onboarding manually instead of having them
// fill the public apply page themselves. Admin is already authenticated, so
// this skips the public path's captcha check and IP rate-limit (neither
// guards anything here) but keeps the duplicate-email/duplicate-open-
// application checks - still meaningful, stops an admin from double-creating
// an application for someone who already applied or already has an account.
// Inserted with the same PENDING status and flows through the exact same
// review queue (getTeacherApplications/updateTeacherApplication) as any
// public submission - no separate admin-only status path.

export async function adminCreateTeacherApplication({ headers, body, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }

  const { fullName, email, phone, qualification, yearsExperience, subjects, preferredMode, availability, state } = body || {};
  if (!fullName || !email || !qualification) {
    set.status = 400;
    return { success: false, error: 'fullName, email, and qualification are required.' };
  }
  const stateResult = normalizeState(state);
  if (!stateResult.ok) {
    set.status = 400;
    return { success: false, error: stateResult.error };
  }
  const normalizedEmail = String(email).trim().toLowerCase();

  const existingUser = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingUser.length > 0) {
    set.status = 400;
    return { success: false, error: 'An account with this email already exists.' };
  }

  const existingApplication = await db.select({ id: teacherApplications.id, status: teacherApplications.status })
    .from(teacherApplications).where(eq(teacherApplications.email, normalizedEmail)).orderBy(desc(teacherApplications.createdAt)).limit(1);
  if (existingApplication.length > 0 && existingApplication[0].status !== 'REJECTED') {
    set.status = 400;
    return { success: false, error: 'An application with this email is already under review.' };
  }

  const [application] = await db.insert(teacherApplications).values({
    fullName,
    email: normalizedEmail,
    phone: phone || null,
    qualification,
    yearsExperience: yearsExperience ?? null,
    subjects: subjects ? JSON.stringify(subjects) : null,
    preferredMode: preferredMode || null,
    availability: availability || null,
    state: stateResult.state,
    resumePath: null,
  }).returning();

  return { success: true, application };
}

// ── Admin: review queue ──────────────────────────────────────────────────────

export async function getTeacherApplications({ headers, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select().from(teacherApplications).orderBy(desc(teacherApplications.createdAt));
  const out = await Promise.all(rows.map(async (a) => ({
    ...a,
    subjects: a.subjects ? JSON.parse(a.subjects) : [],
    resumeUrl: await signRecordingUrl(a.resumePath),
  })));
  return { success: true, applications: out };
}

const VALID_TRANSITIONS = new Set(['SHORTLISTED', 'REJECTED', 'APPROVED']);

export async function updateTeacherApplication({ headers, params, body, set }: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { applicationId } = params;
  const { status, reviewNote } = body || {};
  if (!VALID_TRANSITIONS.has(status)) {
    set.status = 400;
    return { success: false, error: `Invalid status: ${status}` };
  }

  const rows = await db.select().from(teacherApplications).where(eq(teacherApplications.id, applicationId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Application not found.' };
  }
  const application = rows[0];

  if (status === 'APPROVED') {
    if (application.createdUserId) {
      set.status = 400;
      return { success: false, error: 'An account has already been created for this application.' };
    }
    const provisioned = await provisionInvitedAccount({
      email: application.email,
      fullName: application.fullName,
      role: 'TEACHER',
      triggeredBy: user.id,
      extra: {
        phone: application.phone,
        state: application.state,
        qualification: application.qualification,
        yearsExperience: application.yearsExperience,
        subjectsTaught: application.subjects,
      },
    });
    if (!provisioned.ok) {
      set.status = 500;
      return { success: false, error: provisioned.error };
    }
    const [updated] = await db.update(teacherApplications).set({
      status: 'APPROVED',
      reviewNote: reviewNote || null,
      reviewedBy: user.id,
      reviewedAt: new Date(),
      createdUserId: provisioned.userId,
    }).where(eq(teacherApplications.id, applicationId)).returning();
    return { success: true, application: updated };
  }

  const [updated] = await db.update(teacherApplications).set({
    status,
    reviewNote: reviewNote || null,
    reviewedBy: user.id,
    reviewedAt: new Date(),
  }).where(eq(teacherApplications.id, applicationId)).returning();

  return { success: true, application: updated };
}
