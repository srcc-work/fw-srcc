import { db } from '../../shared/db';
import { doubts, batches, batchStudents, users } from '../../shared/schema';
import { eq, and, desc } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';
import { createNotification } from '../../shared/notificationHelper';

const doubtStudent = alias(users, 'doubt_student');
const doubtTeacher = alias(users, 'doubt_teacher');

const ATTACHMENT_EXTENSIONS: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function validateFileName(fileName: string): { ok: true } | { ok: false; error: string } {
  const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  if (!ATTACHMENT_EXTENSIONS[ext]) {
    return { ok: false, error: 'Unsupported file type. Allowed: PDF, DOC/DOCX, PNG, JPG, WEBP.' };
  }
  return { ok: true };
}

async function isStudentInBatch(batchId: string, studentId: string): Promise<boolean> {
  const rows = await db.select().from(batchStudents)
    .where(and(eq(batchStudents.batchId, batchId), eq(batchStudents.studentId, studentId))).limit(1);
  return rows.length > 0;
}

// ── Student: upload an attachment, then submit a doubt ──────────────────────

export const generateDoubtUploadUrl = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized. Only students can attach doubt files.' };
  }
  const { fileName } = body;
  if (!fileName) {
    set.status = 400;
    return { success: false, error: 'fileName is required.' };
  }
  const check = validateFileName(fileName);
  if (!check.ok) {
    set.status = 400;
    return { success: false, error: check.error };
  }
  const uploadData = await generateUploadUrl(fileName, 'doubt-attachments');
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL' };
  }
  return { success: true, uploadUrl: uploadData.signedUrl, path: uploadData.path };
};

/** Saves a doubt and tells the batch's teacher. Used by the app and by WhatsApp. */
export async function addDoubt(d: { studentId: string; batch: { id: string; name: string; subject: string; teacherId: string }; question: string; description?: string | null; attachmentPath?: string | null }) {
  const [doubt] = await db.insert(doubts).values({
    studentId: d.studentId, batchId: d.batch.id, teacherId: d.batch.teacherId, subject: d.batch.subject,
    question: d.question, description: d.description || null, attachmentPath: d.attachmentPath || null,
  }).returning();
  await createNotification({
    userId: d.batch.teacherId, category: 'SYSTEM', type: 'NEW_DOUBT', title: 'New Doubt Submitted',
    message: `A student asked a doubt in ${d.batch.subject} (${d.batch.name}): "${d.question.slice(0, 300)}"`,
    metadata: { doubtId: doubt.id, action: 'OPEN_DOUBT' },
  });
  return doubt;
}

export const createDoubt = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized. Only students can submit doubts.' };
  }
  const { batchId, question, description, attachmentPath } = body;
  if (!batchId || !question) {
    set.status = 400;
    return { success: false, error: 'batchId and question are required.' };
  }
  if (!(await isStudentInBatch(batchId, user.id))) {
    set.status = 403;
    return { success: false, error: 'Forbidden: you are not enrolled in this batch.' };
  }
  const batchRows = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
  if (batchRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Batch not found.' };
  }
  const batch = batchRows[0];

  const doubt = await addDoubt({ studentId: user.id, batch, question, description, attachmentPath });

  return { success: true, doubt };
};

// ── Student: own doubt tracker ───────────────────────────────────────────────

export const getStudentDoubts = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    id: doubts.id,
    batchId: doubts.batchId,
    subject: doubts.subject,
    question: doubts.question,
    description: doubts.description,
    attachmentPath: doubts.attachmentPath,
    status: doubts.status,
    answer: doubts.answer,
    answerAttachmentPath: doubts.answerAttachmentPath,
    answeredAt: doubts.answeredAt,
    resolvedAt: doubts.resolvedAt,
    createdAt: doubts.createdAt,
    teacherName: users.fullName,
    batchName: batches.name,
  })
    .from(doubts)
    .leftJoin(users, eq(doubts.teacherId, users.id))
    .innerJoin(batches, eq(doubts.batchId, batches.id))
    .where(eq(doubts.studentId, user.id))
    .orderBy(desc(doubts.createdAt));

  const out = await Promise.all(rows.map(async (d) => ({
    ...d,
    attachmentUrl: await signRecordingUrl(d.attachmentPath),
    answerAttachmentUrl: await signRecordingUrl(d.answerAttachmentPath),
  })));

  return { success: true, doubts: out };
};

// ── Student: which batches can this student ask a doubt against ─────────────

export const getDoubtBatchOptions = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    id: batches.id,
    name: batches.name,
    subject: batches.subject,
  })
    .from(batchStudents)
    .innerJoin(batches, eq(batchStudents.batchId, batches.id))
    .where(eq(batchStudents.studentId, user.id));

  return { success: true, batches: rows };
};

// ── Teacher: doubt queue for their own batches ───────────────────────────────

export const getTeacherDoubts = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    id: doubts.id,
    batchId: doubts.batchId,
    subject: doubts.subject,
    question: doubts.question,
    description: doubts.description,
    attachmentPath: doubts.attachmentPath,
    status: doubts.status,
    answer: doubts.answer,
    answerAttachmentPath: doubts.answerAttachmentPath,
    answeredAt: doubts.answeredAt,
    resolvedAt: doubts.resolvedAt,
    createdAt: doubts.createdAt,
    studentName: users.fullName,
    batchName: batches.name,
  })
    .from(doubts)
    .innerJoin(users, eq(doubts.studentId, users.id))
    .innerJoin(batches, eq(doubts.batchId, batches.id))
    .where(eq(doubts.teacherId, user.id))
    .orderBy(desc(doubts.createdAt));

  const out = await Promise.all(rows.map(async (d) => ({
    ...d,
    attachmentUrl: await signRecordingUrl(d.attachmentPath),
    answerAttachmentUrl: await signRecordingUrl(d.answerAttachmentPath),
  })));

  return { success: true, doubts: out };
};

// ── Teacher: move a doubt through the queue / answer it ─────────────────────

const VALID_STATUSES = new Set(['NEW', 'IN_PROGRESS', 'ANSWERED', 'RESOLVED']);

export const updateDoubt = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { doubtId } = params;
  const doubtRows = await db.select().from(doubts).where(eq(doubts.id, doubtId)).limit(1);
  if (doubtRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Doubt not found.' };
  }
  if (doubtRows[0].teacherId !== user.id) {
    set.status = 403;
    return { success: false, error: 'Forbidden: not your doubt to manage.' };
  }

  const { status, answer, answerAttachmentPath } = body;
  const updates: Record<string, any> = { updatedAt: new Date() };
  if (status !== undefined) {
    if (!VALID_STATUSES.has(status)) {
      set.status = 400;
      return { success: false, error: `Invalid status: ${status}` };
    }
    updates.status = status;
    if (status === 'RESOLVED' && !doubtRows[0].resolvedAt) updates.resolvedAt = new Date();
  }
  if (answer !== undefined) {
    updates.answer = answer;
    updates.answeredBy = user.id;
    updates.answeredAt = new Date();
    updates.answerAttachmentPath = answerAttachmentPath || null;
    if (status === undefined) updates.status = 'ANSWERED';
  }

  const [updated] = await db.update(doubts).set(updates).where(eq(doubts.id, doubtId)).returning();

  if (answer !== undefined || (status && status !== doubtRows[0].status)) {
    try {
      await createNotification({
        userId: doubtRows[0].studentId,
        category: 'SYSTEM',
        type: 'DOUBT_UPDATED',
        title: answer !== undefined ? 'Your doubt was answered' : 'Doubt status updated',
        message: answer !== undefined && answer ? `"${doubtRows[0].question.slice(0, 80)}": ${String(answer).slice(0, 600)}` : `"${doubtRows[0].question.slice(0, 80)}" is now ${updated.status.toLowerCase().replace('_', ' ')}.`,
        metadata: { doubtId, action: 'OPEN_DOUBT' },
      });
    } catch (err) {
      console.error('Error sending doubt-updated notification:', err);
    }
  }

  return { success: true, doubt: updated };
};

// ── Admin: read-only overview across every batch's doubt queue ──────────────
// Admin monitors, never answers - answering stays the teacher's responsibility.

export const getAdminDoubtsOverview = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }

  const rows = await db.select({
    id: doubts.id,
    batchId: doubts.batchId,
    subject: doubts.subject,
    question: doubts.question,
    description: doubts.description,
    attachmentPath: doubts.attachmentPath,
    status: doubts.status,
    answer: doubts.answer,
    answerAttachmentPath: doubts.answerAttachmentPath,
    answeredAt: doubts.answeredAt,
    resolvedAt: doubts.resolvedAt,
    createdAt: doubts.createdAt,
    studentName: doubtStudent.fullName,
    teacherName: doubtTeacher.fullName,
    batchName: batches.name,
  })
    .from(doubts)
    .innerJoin(doubtStudent, eq(doubts.studentId, doubtStudent.id))
    .leftJoin(doubtTeacher, eq(doubts.teacherId, doubtTeacher.id))
    .innerJoin(batches, eq(doubts.batchId, batches.id))
    .orderBy(desc(doubts.createdAt));

  const out = await Promise.all(rows.map(async (d) => ({
    ...d,
    attachmentUrl: await signRecordingUrl(d.attachmentPath),
    answerAttachmentUrl: await signRecordingUrl(d.answerAttachmentPath),
  })));

  const counts = {
    NEW: 0, IN_PROGRESS: 0, ANSWERED: 0, RESOLVED: 0,
  } as Record<string, number>;
  for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;

  return { success: true, doubts: out, counts };
};
