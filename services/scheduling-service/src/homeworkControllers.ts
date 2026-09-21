import { db } from '../../shared/db';
import { homeworkAssignments, homeworkSubmissions, classes, classEnrollments, batchStudents, timetables, students, users } from '../../shared/schema';
import { eq, and, inArray, desc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';
import { createBulkNotifications } from '../../shared/notificationHelper';

// Same batch-then-direct-enrollment shape used everywhere else in this
// codebase (studentJoinRoom, poll-handler.ts's isStudentEnrolled).
async function isStudentEnrolledInClass(classId: string, studentId: string): Promise<boolean> {
  const tRecords = await db.select({ batchId: timetables.batchId }).from(timetables).where(eq(timetables.classId, classId)).limit(1);
  if (tRecords.length > 0 && tRecords[0].batchId) {
    const rows = await db.select().from(batchStudents)
      .where(and(eq(batchStudents.batchId, tRecords[0].batchId), eq(batchStudents.studentId, studentId))).limit(1);
    if (rows.length > 0) return true;
  }
  const rows = await db.select().from(classEnrollments)
    .where(and(eq(classEnrollments.classId, classId), eq(classEnrollments.studentId, studentId))).limit(1);
  return rows.length > 0;
}

const ATTACHMENT_EXTENSIONS: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function validateFileName(fileName: string): { ok: true } | { ok: false; error: string } {
  const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  if (!ATTACHMENT_EXTENSIONS[ext]) {
    return { ok: false, error: 'Unsupported file type. Allowed: PDF, DOC/DOCX, PPT/PPTX, PNG, JPG, WEBP, GIF.' };
  }
  return { ok: true };
}

// ── Teacher: create + manage a class's homework assignment ──────────────────

export const generateHomeworkUploadUrl = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized. Only teachers can attach homework files.' };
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
  const uploadData = await generateUploadUrl(fileName, 'homework-assignments');
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL' };
  }
  return { success: true, uploadUrl: uploadData.signedUrl, path: uploadData.path };
};

export const createHomework = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { classId } = params;
  const { title, description, fileName, filePath, fileType, dueAt } = body;
  if (!title || !dueAt) {
    set.status = 400;
    return { success: false, error: 'title and dueAt are required.' };
  }
  const dueDate = new Date(dueAt);
  if (Number.isNaN(dueDate.getTime())) {
    set.status = 400;
    return { success: false, error: 'dueAt is not a valid date.' };
  }

  const classRecord = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  if (classRecord.length === 0) {
    set.status = 404;
    return { success: false, error: 'Class not found.' };
  }
  if (classRecord[0].teacherId !== user.id && !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: not your class.' };
  }

  const [homework] = await db.insert(homeworkAssignments).values({
    classId,
    teacherId: user.id,
    title,
    description: description || null,
    fileName: fileName || null,
    filePath: filePath || null,
    fileType: fileType || null,
    dueAt: dueDate,
  }).returning();

  // Notify enrolled students, same fan-out shape as createClassNote's notifications.
  try {
    const className = classRecord[0].title || 'your class';
    const enrollments = await db.select().from(classEnrollments).where(eq(classEnrollments.classId, classId));
    let studentIds = enrollments.map((e) => e.studentId);
    const tRecords = await db.select({ batchId: timetables.batchId }).from(timetables).where(eq(timetables.classId, classId));
    if (tRecords.length > 0 && tRecords[0].batchId) {
      const be = await db.select({ id: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, tRecords[0].batchId));
      studentIds = [...studentIds, ...be.map((e) => e.id)];
    }
    studentIds = [...new Set(studentIds)];
    if (studentIds.length > 0) {
      await createBulkNotifications(studentIds, {
        category: 'CLASS',
        type: 'NEW_HOMEWORK',
        title: 'New Homework Assigned',
        message: `"${title}" was assigned for ${className}, due ${dueDate.toLocaleDateString()}.`,
        metadata: { classId, homeworkId: homework.id, action: 'OPEN_HOMEWORK' },
      });
    }
  } catch (err) {
    console.error('Error sending homework notifications:', err);
  }

  return { success: true, homework };
};

export const deleteHomework = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { homeworkId } = params;
  await db.delete(homeworkAssignments).where(and(eq(homeworkAssignments.id, homeworkId), eq(homeworkAssignments.teacherId, user.id)));
  return { success: true };
};

// ── Shared read: teacher (own class) or enrolled student ────────────────────
// Returns the assignment(s) for a class plus, for a student caller, their
// own submission (if any) with a freshly-signed download URL - this is the
// one endpoint host/learn both read from.

export const getClassHomework = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) {
    set.status = 401;
    return { success: false, error: 'Unauthorized' };
  }
  const { classId } = params;

  const classRecord = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  if (classRecord.length === 0) {
    set.status = 404;
    return { success: false, error: 'Class not found.' };
  }

  const isTeacherOwner = classRecord[0].teacherId === user.id;
  const isAdmin = user.roles.includes('ADMIN');
  let requestingStudentId: string | null = null;
  if (!isTeacherOwner && !isAdmin) {
    if (user.roles.includes('STUDENT') && await isStudentEnrolledInClass(classId, user.id)) {
      requestingStudentId = user.id;
    } else {
      set.status = 403;
      return { success: false, error: 'Forbidden.' };
    }
  }

  const assignments = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.classId, classId));

  const out = await Promise.all(assignments.map(async (hw) => {
    const fileUrl = hw.filePath ? await signRecordingUrl(hw.filePath) : null;
    let ownSubmission: any = null;
    if (requestingStudentId) {
      const subRows = await db.select().from(homeworkSubmissions)
        .where(and(eq(homeworkSubmissions.homeworkId, hw.id), eq(homeworkSubmissions.studentId, requestingStudentId))).limit(1);
      if (subRows.length > 0) {
        ownSubmission = {
          id: subRows[0].id,
          fileName: subRows[0].fileName,
          fileUrl: await signRecordingUrl(subRows[0].filePath),
          submittedAt: subRows[0].submittedAt,
          score: subRows[0].score,
          feedback: subRows[0].feedback,
          gradedAt: subRows[0].gradedAt,
        };
      }
    }
    return {
      id: hw.id,
      classId: hw.classId,
      title: hw.title,
      description: hw.description,
      fileName: hw.fileName,
      fileUrl,
      dueAt: hw.dueAt,
      createdAt: hw.createdAt,
      isPastDue: new Date() > new Date(hw.dueAt),
      ownSubmission,
      // Only the owning teacher/admin gets the full roster's submission
      // status - never leak who-submitted-what to other students.
      submissionCount: isTeacherOwner || isAdmin
        ? (await db.select().from(homeworkSubmissions).where(eq(homeworkSubmissions.homeworkId, hw.id))).length
        : undefined,
    };
  }));

  return { success: true, homework: out };
};

// ── Teacher: flat "Assignments" tab across every class they teach ───────────
// Same aggregation shape as getStudentAllHomework, but scoped to classes the
// caller owns (or every class for admin), plus per-assignment submission
// counts so the Assignments tab can show a "3/12 graded" style summary
// without a second round-trip per row.

export const getTeacherAllHomework = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || (!user.roles.includes('TEACHER') && !user.roles.includes('ADMIN'))) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const isAdmin = user.roles.includes('ADMIN');

  const classRows = isAdmin
    ? await db.select({ id: classes.id, title: classes.title, teacherId: classes.teacherId }).from(classes)
    : await db.select({ id: classes.id, title: classes.title, teacherId: classes.teacherId }).from(classes).where(eq(classes.teacherId, user.id));
  const classIds = classRows.map((c) => c.id);
  if (classIds.length === 0) return { success: true, homework: [] };
  const classTitleById = new Map(classRows.map((c) => [c.id, c.title]));

  const assignments = await db.select().from(homeworkAssignments)
    .where(inArray(homeworkAssignments.classId, classIds))
    .orderBy(desc(homeworkAssignments.dueAt));

  const out = await Promise.all(assignments.map(async (hw) => {
    const subs = await db.select().from(homeworkSubmissions).where(eq(homeworkSubmissions.homeworkId, hw.id));
    return {
      id: hw.id,
      classId: hw.classId,
      classTitle: classTitleById.get(hw.classId) || 'Class',
      title: hw.title,
      description: hw.description,
      dueAt: hw.dueAt,
      createdAt: hw.createdAt,
      isPastDue: new Date() > new Date(hw.dueAt),
      submissionCount: subs.length,
      gradedCount: subs.filter((s) => s.score !== null).length,
    };
  }));

  return { success: true, homework: out };
};

// ── Teacher: list submissions for one assignment, to grade ──────────────────

export const getHomeworkSubmissions = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || (!user.roles.includes('TEACHER') && !user.roles.includes('ADMIN'))) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { homeworkId } = params;
  const hwRows = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, homeworkId)).limit(1);
  if (hwRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Homework not found.' };
  }
  const hw = hwRows[0];
  if (hw.teacherId !== user.id && !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: not your assignment.' };
  }

  const subs = await db.select({
    id: homeworkSubmissions.id,
    studentId: homeworkSubmissions.studentId,
    fileName: homeworkSubmissions.fileName,
    filePath: homeworkSubmissions.filePath,
    submittedAt: homeworkSubmissions.submittedAt,
    score: homeworkSubmissions.score,
    feedback: homeworkSubmissions.feedback,
    gradedAt: homeworkSubmissions.gradedAt,
    studentName: users.fullName,
  }).from(homeworkSubmissions)
    .innerJoin(users, eq(homeworkSubmissions.studentId, users.id))
    .where(eq(homeworkSubmissions.homeworkId, homeworkId))
    .orderBy(desc(homeworkSubmissions.submittedAt));

  const out = await Promise.all(subs.map(async (s) => ({
    ...s,
    fileUrl: await signRecordingUrl(s.filePath),
  })));

  return { success: true, homework: { id: hw.id, title: hw.title, dueAt: hw.dueAt }, submissions: out };
};

// ── Teacher: grade one submission ────────────────────────────────────────────

export const gradeHomeworkSubmission = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || (!user.roles.includes('TEACHER') && !user.roles.includes('ADMIN'))) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { submissionId } = params;
  const { score, feedback } = body;
  if (score === undefined || score === null || Number.isNaN(Number(score))) {
    set.status = 400;
    return { success: false, error: 'A numeric score is required.' };
  }

  const subRows = await db.select().from(homeworkSubmissions).where(eq(homeworkSubmissions.id, submissionId)).limit(1);
  if (subRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Submission not found.' };
  }
  const hwRows2 = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, subRows[0].homeworkId)).limit(1);
  if (hwRows2.length === 0 || (hwRows2[0].teacherId !== user.id && !user.roles.includes('ADMIN'))) {
    set.status = 403;
    return { success: false, error: 'Forbidden: not your assignment.' };
  }

  const [updated] = await db.update(homeworkSubmissions)
    .set({ score: Number(score), feedback: feedback || null, gradedAt: new Date() })
    .where(eq(homeworkSubmissions.id, submissionId))
    .returning();

  try {
    await createBulkNotifications([subRows[0].studentId], {
      category: 'CLASS',
      type: 'HOMEWORK_GRADED',
      title: 'Homework Graded',
      message: `Your submission for "${hwRows2[0].title}" was graded: ${score}.`,
      metadata: { homeworkId: hwRows2[0].id, action: 'OPEN_HOMEWORK' },
    });
  } catch (err) {
    console.error('Error sending homework-graded notification:', err);
  }

  return { success: true, submission: updated };
};

// ── Student: submit (upload URL + create record), and redownload own file ──

export const generateHomeworkSubmissionUploadUrl = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || (!user.roles.includes('STUDENT') && (await db.select().from(students).where(eq(students.id, user.id)).limit(1)).length === 0)) {
    set.status = 403;
    return { success: false, error: 'Unauthorized. Only students can submit homework.' };
  }
  const { homeworkId } = params;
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

  const hwRows = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, homeworkId)).limit(1);
  if (hwRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Homework not found.' };
  }
  const hw = hwRows[0];

  if (!(await isStudentEnrolledInClass(hw.classId, user.id))) {
    set.status = 403;
    return { success: false, error: 'Forbidden: you are not enrolled in this class.' };
  }
  // Server-enforced deadline - a client-side countdown can drift or be
  // bypassed entirely.
  if (new Date() > new Date(hw.dueAt)) {
    set.status = 400;
    return { success: false, error: 'The submission deadline for this homework has passed.' };
  }
  const existing = await db.select().from(homeworkSubmissions)
    .where(and(eq(homeworkSubmissions.homeworkId, homeworkId), eq(homeworkSubmissions.studentId, user.id))).limit(1);
  if (existing.length > 0) {
    set.status = 400;
    return { success: false, error: 'You have already submitted this homework. Only one submission is allowed.' };
  }

  const uploadData = await generateUploadUrl(fileName, 'homework-submissions');
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL' };
  }
  return { success: true, uploadUrl: uploadData.signedUrl, path: uploadData.path };
};

export const submitHomework = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) {
    set.status = 401;
    return { success: false, error: 'Unauthorized' };
  }
  const { homeworkId } = params;
  const { fileName, filePath, fileType } = body;
  if (!fileName || !filePath) {
    set.status = 400;
    return { success: false, error: 'fileName and filePath are required.' };
  }

  const hwRows = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, homeworkId)).limit(1);
  if (hwRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Homework not found.' };
  }
  const hw = hwRows[0];

  if (!(await isStudentEnrolledInClass(hw.classId, user.id))) {
    set.status = 403;
    return { success: false, error: 'Forbidden: you are not enrolled in this class.' };
  }
  if (new Date() > new Date(hw.dueAt)) {
    set.status = 400;
    return { success: false, error: 'The submission deadline for this homework has passed.' };
  }

  try {
    const [submission] = await db.insert(homeworkSubmissions).values({
      homeworkId,
      studentId: user.id,
      fileName,
      filePath,
      fileType: fileType || null,
    }).returning();
    return { success: true, submission };
  } catch (err: any) {
    // Unique(homeworkId, studentId) backstop for a race between the
    // app-level check above and a near-simultaneous duplicate request.
    if (err.message?.includes('unique') || err.message?.includes('duplicate')) {
      set.status = 400;
      return { success: false, error: 'You have already submitted this homework. Only one submission is allowed.' };
    }
    set.status = 500;
    return { success: false, error: 'Failed to save submission.' };
  }
};

// ── Student: flat "Assignments" page across every enrolled class/batch ──────
// homeworkAssignments is per-class; the student-facing Assignments nav item
// needs one flat list across all of a student's classes, so this aggregates
// getClassHomework's per-class logic across the student's full roster
// instead of the caller having to loop per-class themselves.

export const getStudentAllHomework = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) {
    set.status = 401;
    return { success: false, error: 'Unauthorized' };
  }

  const directClassIds = (await db.select({ classId: classEnrollments.classId }).from(classEnrollments)
    .where(eq(classEnrollments.studentId, user.id))).map((r) => r.classId);
  const myBatchIds = (await db.select({ batchId: batchStudents.batchId }).from(batchStudents)
    .where(eq(batchStudents.studentId, user.id))).map((r) => r.batchId);
  const batchClassIds = myBatchIds.length > 0
    ? (await db.select({ classId: timetables.classId }).from(timetables).where(inArray(timetables.batchId, myBatchIds))).map((r) => r.classId).filter((id): id is string => !!id)
    : [];
  const classIds = [...new Set([...directClassIds, ...batchClassIds])];
  if (classIds.length === 0) return { success: true, homework: [] };

  const assignments = await db.select({
    id: homeworkAssignments.id,
    classId: homeworkAssignments.classId,
    title: homeworkAssignments.title,
    description: homeworkAssignments.description,
    fileName: homeworkAssignments.fileName,
    filePath: homeworkAssignments.filePath,
    dueAt: homeworkAssignments.dueAt,
    createdAt: homeworkAssignments.createdAt,
    classTitle: classes.title,
  }).from(homeworkAssignments)
    .innerJoin(classes, eq(homeworkAssignments.classId, classes.id))
    .where(inArray(homeworkAssignments.classId, classIds))
    .orderBy(desc(homeworkAssignments.dueAt));

  const out = await Promise.all(assignments.map(async (hw) => {
    const fileUrl = hw.filePath ? await signRecordingUrl(hw.filePath) : null;
    const subRows = await db.select().from(homeworkSubmissions)
      .where(and(eq(homeworkSubmissions.homeworkId, hw.id), eq(homeworkSubmissions.studentId, user.id))).limit(1);
    const ownSubmission = subRows.length > 0 ? {
      id: subRows[0].id,
      fileName: subRows[0].fileName,
      fileUrl: await signRecordingUrl(subRows[0].filePath),
      submittedAt: subRows[0].submittedAt,
      score: subRows[0].score,
      feedback: subRows[0].feedback,
      gradedAt: subRows[0].gradedAt,
    } : null;
    return {
      id: hw.id,
      classId: hw.classId,
      classTitle: hw.classTitle,
      title: hw.title,
      description: hw.description,
      fileName: hw.fileName,
      fileUrl,
      dueAt: hw.dueAt,
      createdAt: hw.createdAt,
      isPastDue: new Date() > new Date(hw.dueAt),
      ownSubmission,
    };
  }));

  return { success: true, homework: out };
};

