import { db } from '../../shared/db';
import { certificates, certificateRules, batches, users, teachers } from '../../shared/schema';
import { eq, desc, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { signRecordingUrl } from '../../shared/storageUrl';
import { createNotification } from '../../shared/notificationHelper';
import { nanoid } from 'nanoid';
import { renderDocumentTemplate } from './documentRenderService';

// Public landing origin, used to build the shareable /verify/:code link
// stamped onto every rendered certificate's QR code and returned to the
// student for the Share button. No existing FRONTEND_URL convention in this
// codebase to reuse (see generateAuthLink.ts's AUTH_FRONTEND_URL, itself
// unset in local dev) - falls back to landing's documented dev port.
const LANDING_FRONTEND_URL = process.env.LANDING_FRONTEND_URL || 'http://localhost:3110';

// ── Student: own certificate wall ────────────────────────────────────────────

// studentId holds any certificate holder's user id, so teachers use the same table.
export const getMyCertificates = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.some((r: string) => r === 'STUDENT' || r === 'TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select().from(certificates)
    .where(eq(certificates.studentId, user.id))
    .orderBy(desc(certificates.issuedAt));

  const out = await Promise.all(rows.map(async (c) => ({
    ...c,
    fileUrl: await signRecordingUrl(c.filePath),
    verifyUrl: c.verificationCode ? `${LANDING_FRONTEND_URL}/verify/${c.verificationCode}` : null,
  })));
  return { success: true, certificates: out };
};

// ── Public: anonymous verification, no auth ──────────────────────────────────
// Deliberately minimal response - just enough to confirm authenticity to a
// third party (employer/institution checking a cert is real) without
// leaking anything beyond what the certificate itself already shows.
export const verifyCertificatePublic = async ({ params, set }: any) => {
  const { code } = params;
  if (!code) {
    set.status = 400;
    return { success: false, valid: false };
  }
  const rows = await db.select({
    title: certificates.title,
    batchName: certificates.batchName,
    issuedAt: certificates.issuedAt,
    holderName: users.fullName,
  })
    .from(certificates)
    .innerJoin(users, eq(certificates.studentId, users.id))
    .where(eq(certificates.verificationCode, code))
    .limit(1);

  if (!rows[0]) {
    return { success: true, valid: false };
  }
  return { success: true, valid: true, ...rows[0] };
};

// ── Admin: manual issue + rule management ────────────────────────────────────

export const getAdminCertificates = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const certRows = await db.select({
    id: certificates.id,
    studentId: certificates.studentId,
    studentName: users.fullName,
    isTeacher: sql<boolean>`exists (select 1 from ${teachers} where ${teachers.id} = ${certificates.studentId})`,
    batchId: certificates.batchId,
    batchName: certificates.batchName,
    title: certificates.title,
    description: certificates.description,
    trigger: certificates.trigger,
    issuedAt: certificates.issuedAt,
    filePath: certificates.filePath,
  })
    .from(certificates)
    .innerJoin(users, eq(certificates.studentId, users.id))
    .orderBy(desc(certificates.issuedAt));

  const rows = await Promise.all(certRows.map(async ({ filePath, ...rest }) => ({
    ...rest,
    fileUrl: filePath ? await signRecordingUrl(filePath) : null,
  })));

  const rules = await db.select({
    id: certificateRules.id,
    batchId: certificateRules.batchId,
    batchName: batches.name,
    trigger: certificateRules.trigger,
    thresholdPercent: certificateRules.thresholdPercent,
    title: certificateRules.title,
    isActive: certificateRules.isActive,
  })
    .from(certificateRules)
    .innerJoin(batches, eq(certificateRules.batchId, batches.id))
    .orderBy(desc(certificateRules.createdAt));

  return { success: true, certificates: rows, rules };
};

export const issueCertificateAdmin = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { studentId, batchId, title, description, templateId } = body;
  if (!studentId || !title) {
    set.status = 400;
    return { success: false, error: 'studentId and title are required.' };
  }
  let batchName: string | null = null;
  if (batchId) {
    const b = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
    batchName = b[0]?.name || null;
  }
  const [student] = await db.select().from(users).where(eq(users.id, studentId)).limit(1);
  if (!student) {
    set.status = 404;
    return { success: false, error: 'Person not found.' };
  }

  const verificationCode = nanoid(12);
  let filePath: string | null = null;

  if (templateId) {
    filePath = await renderDocumentTemplate(templateId, {
      studentName: student.fullName || '',
      batchName: batchName || '',
      title,
      issueDate: new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' }),
      verificationCode,
      verificationUrl: `${LANDING_FRONTEND_URL}/verify/${verificationCode}`,
    }, `certificate-${studentId}-${Date.now()}.png`);
  }

  const [row] = await db.insert(certificates).values({
    studentId,
    batchId: batchId || null,
    batchName,
    title,
    description: description || null,
    trigger: 'MANUAL',
    issuedBy: user.id,
    templateId: templateId || null,
    verificationCode,
    filePath,
  }).returning();

  try {
    await createNotification({
      userId: studentId,
      category: 'SYSTEM',
      type: 'CERTIFICATE_ISSUED',
      title: 'New certificate issued',
      message: `You've been awarded "${title}".`,
      metadata: { certificateId: row.id },
    });
  } catch (err) {
    console.error('Error sending certificate-issued notification:', err);
  }

  return { success: true, certificate: row };
};

export const createCertificateRuleAdmin = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { batchId, trigger, thresholdPercent, title } = body;
  if (!batchId || !trigger || !title) {
    set.status = 400;
    return { success: false, error: 'batchId, trigger and title are required.' };
  }
  if (trigger !== 'BATCH_COMPLETION' && (thresholdPercent === undefined || thresholdPercent === null)) {
    set.status = 400;
    return { success: false, error: 'thresholdPercent is required for this trigger type.' };
  }
  const [row] = await db.insert(certificateRules).values({
    batchId,
    trigger,
    thresholdPercent: thresholdPercent ?? null,
    title,
    createdBy: user.id,
  }).returning();
  return { success: true, rule: row };
};

export const deleteCertificateRuleAdmin = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  await db.delete(certificateRules).where(eq(certificateRules.id, params.ruleId));
  return { success: true };
};
