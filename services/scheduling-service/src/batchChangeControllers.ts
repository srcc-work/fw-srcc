import { db } from '../../shared/db';
import { batchChangeRequests, batches, batchStudents, users, admins } from '../../shared/schema';
import { eq, and, desc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { isStudentInBatch } from './batchAccess';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';
import { createNotification, createBulkNotifications } from '../../shared/notificationHelper';

function serialize(b: any) {
  return {
    id: b.id,
    currentBatchId: b.currentBatchId,
    currentBatchName: b.currentBatchName,
    targetBatchId: b.targetBatchId,
    targetBatchName: b.targetBatchName,
    reason: b.reason,
    status: b.status,
    reviewNote: b.reviewNote,
    reviewedAt: b.reviewedAt,
    createdAt: b.createdAt,
  };
}

// ── Student: which of own batches can be the "current" side ─────────────────

export const getStudentBatchChangeOptions = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const myRows = await db.select({
    id: batches.id,
    name: batches.name,
    subject: batches.subject,
    grade: batches.grade,
  }).from(batchStudents).innerJoin(batches, eq(batchStudents.batchId, batches.id))
    .where(eq(batchStudents.studentId, user.id));

  const allBatches = await db.select({
    id: batches.id, name: batches.name, subject: batches.subject, grade: batches.grade,
  }).from(batches).where(eq(batches.isDeleted, false));

  return { success: true, myBatches: myRows, allBatches };
};

export const generateBatchChangeUploadUrl = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { fileName } = body;
  if (!fileName) {
    set.status = 400;
    return { success: false, error: 'fileName is required.' };
  }
  const uploadData = await generateUploadUrl(fileName, 'batch-change-requests');
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL.' };
  }
  return { success: true, uploadUrl: uploadData.signedUrl, path: uploadData.path };
};

export const createBatchChangeRequest = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { currentBatchId, targetBatchId, reason, attachmentPath } = body;
  if (!currentBatchId || !targetBatchId || !reason) {
    set.status = 400;
    return { success: false, error: 'currentBatchId, targetBatchId and reason are required.' };
  }
  if (currentBatchId === targetBatchId) {
    set.status = 400;
    return { success: false, error: 'Target batch must differ from current batch.' };
  }
  if (!(await isStudentInBatch(currentBatchId, user.id))) {
    set.status = 403;
    return { success: false, error: 'Forbidden: not enrolled in the stated current batch.' };
  }
  const existing = await db.select().from(batchChangeRequests)
    .where(and(eq(batchChangeRequests.studentId, user.id), eq(batchChangeRequests.status, 'PENDING'))).limit(1);
  if (existing.length > 0) {
    set.status = 400;
    return { success: false, error: 'You already have a pending batch change request.' };
  }

  const [row] = await db.insert(batchChangeRequests).values({
    studentId: user.id, currentBatchId, targetBatchId, reason, attachmentPath: attachmentPath || null,
  }).returning();

  try {
    const [currentBatch] = await db.select({ name: batches.name }).from(batches).where(eq(batches.id, currentBatchId)).limit(1);
    const [targetBatch] = await db.select({ name: batches.name }).from(batches).where(eq(batches.id, targetBatchId)).limit(1);
    const adminRows = await db.select({ id: admins.id }).from(admins);
    await createBulkNotifications(adminRows.map((a) => a.id), {
      category: 'BATCH',
      type: 'BATCH_CHANGE_REQUESTED',
      title: 'New batch change request',
      message: `${user.fullName || user.email} requested to move from "${currentBatch?.name || 'their batch'}" to "${targetBatch?.name || 'a new batch'}".`,
      metadata: { requestId: row.id },
    });
  } catch (err) {
    console.error('Error notifying admins of batch-change request:', err);
  }

  return { success: true, request: row };
};

export const getStudentBatchChangeRequests = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select({
    id: batchChangeRequests.id,
    currentBatchId: batchChangeRequests.currentBatchId,
    targetBatchId: batchChangeRequests.targetBatchId,
    reason: batchChangeRequests.reason,
    attachmentPath: batchChangeRequests.attachmentPath,
    status: batchChangeRequests.status,
    reviewNote: batchChangeRequests.reviewNote,
    reviewedAt: batchChangeRequests.reviewedAt,
    createdAt: batchChangeRequests.createdAt,
  }).from(batchChangeRequests).where(eq(batchChangeRequests.studentId, user.id)).orderBy(desc(batchChangeRequests.createdAt));

  const batchIds = [...new Set(rows.flatMap((r) => [r.currentBatchId, r.targetBatchId]))];
  const batchRows = batchIds.length > 0
    ? await db.select({ id: batches.id, name: batches.name }).from(batches)
    : [];
  const nameById = new Map(batchRows.map((b) => [b.id, b.name]));

  const out = await Promise.all(rows.map(async (r) => ({
    ...serialize({
      ...r,
      currentBatchName: nameById.get(r.currentBatchId) || 'Unknown batch',
      targetBatchName: nameById.get(r.targetBatchId) || 'Unknown batch',
    }),
    attachmentUrl: await signRecordingUrl(r.attachmentPath),
  })));

  return { success: true, requests: out };
};

// ── Admin: review queue ───────────────────────────────────────────────────────

export const getAdminBatchChangeRequests = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const rows = await db.select({
    id: batchChangeRequests.id,
    studentId: batchChangeRequests.studentId,
    studentName: users.fullName,
    currentBatchId: batchChangeRequests.currentBatchId,
    targetBatchId: batchChangeRequests.targetBatchId,
    reason: batchChangeRequests.reason,
    attachmentPath: batchChangeRequests.attachmentPath,
    status: batchChangeRequests.status,
    reviewNote: batchChangeRequests.reviewNote,
    createdAt: batchChangeRequests.createdAt,
  }).from(batchChangeRequests)
    .innerJoin(users, eq(batchChangeRequests.studentId, users.id))
    .orderBy(desc(batchChangeRequests.createdAt));

  const batchIds = [...new Set(rows.flatMap((r) => [r.currentBatchId, r.targetBatchId]))];
  const batchRows = batchIds.length > 0 ? await db.select({ id: batches.id, name: batches.name }).from(batches) : [];
  const nameById = new Map(batchRows.map((b) => [b.id, b.name]));

  const out = await Promise.all(rows.map(async (r) => ({
    ...r,
    currentBatchName: nameById.get(r.currentBatchId) || 'Unknown batch',
    targetBatchName: nameById.get(r.targetBatchId) || 'Unknown batch',
    attachmentUrl: await signRecordingUrl(r.attachmentPath),
  })));

  return { success: true, requests: out };
};

export const decideBatchChangeRequestAdmin = async ({ headers, params, body, set }: any) => {
  const admin = await verifyToken(headers['authorization']);
  if (!admin || !admin.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { decision, reviewNote } = body;
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    set.status = 400;
    return { success: false, error: 'decision must be APPROVED or REJECTED.' };
  }
  const rows = await db.select().from(batchChangeRequests).where(eq(batchChangeRequests.id, params.requestId)).limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Request not found.' };
  }
  const reqRow = rows[0];
  if (reqRow.status !== 'PENDING') {
    set.status = 400;
    return { success: false, error: 'Request already decided.' };
  }

  const [updated] = await db.update(batchChangeRequests).set({
    status: decision, reviewNote: reviewNote || null, reviewedBy: admin.id, reviewedAt: new Date(),
  }).where(eq(batchChangeRequests.id, params.requestId)).returning();

  if (decision === 'APPROVED') {
    await db.delete(batchStudents).where(and(eq(batchStudents.batchId, reqRow.currentBatchId), eq(batchStudents.studentId, reqRow.studentId)));
    await db.insert(batchStudents).values({ batchId: reqRow.targetBatchId, studentId: reqRow.studentId }).onConflictDoNothing();
  }

  try {
    await createNotification({
      userId: reqRow.studentId,
      category: 'SYSTEM',
      type: 'BATCH_CHANGE_DECIDED',
      title: decision === 'APPROVED' ? 'Batch change approved' : 'Batch change rejected',
      message: reviewNote || (decision === 'APPROVED' ? 'Your batch transfer is complete.' : 'Your batch change request was not approved.'),
      metadata: { requestId: reqRow.id },
    });
  } catch (err) {
    console.error('Error sending batch-change-decided notification:', err);
  }

  return { success: true, request: updated };
};
