import { db } from '../../shared/db';
import { homeworkAssignments, homeworkSubmissions, classes, classEnrollments, batchStudents, timetables, students, parentStudentLink } from '../../shared/schema';
import { eq, and, inArray } from 'drizzle-orm';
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

  // Notify enrolled students + their linked parents, same fan-out shape as
  // createClassNote's notifications.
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
      const parents = await db.select().from(parentStudentLink).where(inArray(parentStudentLink.studentId, studentIds));
      const parentIds = [...new Set(parents.map((p) => p.parentId))];
      if (parentIds.length > 0) {
        await createBulkNotifications(parentIds, {
          category: 'CLASS',
          type: 'NEW_HOMEWORK_PARENT',
          title: 'New Homework Assigned',
          message: `"${title}" was assigned for your child's class ${className}, due ${dueDate.toLocaleDateString()}.`,
          metadata: { classId, homeworkId: homework.id, action: 'OPEN_HOMEWORK' },
        });
      }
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

// ── Shared read: teacher (own class), enrolled student, or linked parent ────
// Returns the assignment(s) for a class plus, for a student caller, their
// own submission (if any) with a freshly-signed download URL — this is the
// one endpoint host/learn/parents all read from.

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
    } else if (user.roles.includes('PARENT')) {
      const children = await db.select({ studentId: parentStudentLink.studentId }).from(parentStudentLink).where(eq(parentStudentLink.parentId, user.id));
      const enrolledChild = (await Promise.all(children.map(async (c) => (await isStudentEnrolledInClass(classId, c.studentId)) ? c.studentId : null))).find(Boolean);
      if (!enrolledChild) {
        set.status = 403;
        return { success: false, error: 'Forbidden: no linked child is enrolled in this class.' };
      }
      requestingStudentId = enrolledChild;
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
      // status — never leak who-submitted-what to other students/parents.
      submissionCount: isTeacherOwner || isAdmin
        ? (await db.select().from(homeworkSubmissions).where(eq(homeworkSubmissions.homeworkId, hw.id))).length
        : undefined,
    };
  }));

  return { success: true, homework: out };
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
  // Server-enforced deadline — a client-side countdown can drift or be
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

// ── Parent insights ──────────────────────────────────────────────────────

export const getHomeworkInsights = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('PARENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { studentId } = params;
  const link = await db.select().from(parentStudentLink)
    .where(and(eq(parentStudentLink.parentId, user.id), eq(parentStudentLink.studentId, studentId))).limit(1);
  if (link.length === 0) {
    set.status = 403;
    return { success: false, error: 'Forbidden: not your linked child.' };
  }

  // Every class this child is enrolled in (direct or via batch), then every
  // homework assignment tied to those classes — same batch-then-direct
  // enrollment shape used everywhere else in this file.
  const directEnrollments = await db.select({ classId: classEnrollments.classId }).from(classEnrollments).where(eq(classEnrollments.studentId, studentId));
  const batchRows = await db.select({ batchId: batchStudents.batchId }).from(batchStudents).where(eq(batchStudents.studentId, studentId));
  const batchIds = batchRows.map((b) => b.batchId);
  const batchClassRows = batchIds.length > 0
    ? await db.select({ classId: timetables.classId }).from(timetables).where(inArray(timetables.batchId, batchIds))
    : [];
  const classIds = [...new Set([...directEnrollments.map((e) => e.classId), ...batchClassRows.map((c) => c.classId).filter((id): id is string => !!id)])];

  const assignments = classIds.length > 0
    ? await db.select().from(homeworkAssignments).where(inArray(homeworkAssignments.classId, classIds))
    : [];

  const list = await Promise.all(assignments.map(async (hw) => {
    const subRows = await db.select().from(homeworkSubmissions)
      .where(and(eq(homeworkSubmissions.homeworkId, hw.id), eq(homeworkSubmissions.studentId, studentId))).limit(1);
    const isPastDue = new Date() > new Date(hw.dueAt);
    const submitted = subRows.length > 0;
    return {
      id: hw.id,
      classId: hw.classId,
      title: hw.title,
      dueAt: hw.dueAt,
      submitted,
      submittedAt: submitted ? subRows[0].submittedAt : null,
      status: submitted ? 'SUBMITTED' : isPastDue ? 'MISSED' : 'PENDING',
    };
  }));

  const totalAssigned = list.length;
  const submittedCount = list.filter((h) => h.submitted).length;
  const missedCount = list.filter((h) => h.status === 'MISSED').length;
  const pendingCount = list.filter((h) => h.status === 'PENDING').length;

  return {
    success: true,
    totalAssigned,
    submittedCount,
    missedCount,
    pendingCount,
    submissionRatePct: totalAssigned > 0 ? Math.round((submittedCount / totalAssigned) * 100) : null,
    recent: list.sort((a, b) => new Date(b.dueAt).getTime() - new Date(a.dueAt).getTime()).slice(0, 10),
  };
};
