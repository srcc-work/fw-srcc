import { db } from '../../shared/db';
import { courses, courseModules, courseEpisodes, batches, batchStudents, users, admins } from '../../shared/schema';
import { eq, and, desc, asc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';
import { isStudentInBatch } from './batchAccess';
import { createBulkNotifications, createNotification } from '../../shared/notificationHelper';

const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.m4v']);

function validateVideoName(fileName: string): { ok: true } | { ok: false; error: string } {
  const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  if (!VIDEO_EXTENSIONS.has(ext)) {
    return { ok: false, error: 'Unsupported video type. Allowed: MP4, WEBM, MOV, M4V.' };
  }
  return { ok: true };
}

async function isTeacherOfBatch(batchId: string, teacherId: string): Promise<boolean> {
  const rows = await db.select().from(batches).where(and(eq(batches.id, batchId), eq(batches.teacherId, teacherId))).limit(1);
  return rows.length > 0;
}

// ── Teacher/Admin: create a course under one of their batches ───────────────

export const createCourse = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || (!user.roles.includes('TEACHER') && !user.roles.includes('ADMIN'))) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { batchId, title, description } = body;
  if (!batchId || !title) {
    set.status = 400;
    return { success: false, error: 'batchId and title are required.' };
  }
  const isAdmin = user.roles.includes('ADMIN');
  if (!isAdmin && !(await isTeacherOfBatch(batchId, user.id))) {
    set.status = 403;
    return { success: false, error: 'Forbidden: not your batch.' };
  }
  const [row] = await db.insert(courses).values({
    batchId, ownerId: user.id, ownerType: isAdmin ? 'ADMIN' : 'TEACHER', title, description: description || null,
  }).returning();
  return { success: true, course: row };
};

export const updateCourse = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) { set.status = 401; return { success: false, error: 'Unauthorized' }; }
  const rows = await db.select().from(courses).where(eq(courses.id, params.courseId)).limit(1);
  if (rows.length === 0) { set.status = 404; return { success: false, error: 'Course not found.' }; }
  const course = rows[0];
  const isOwner = course.ownerId === user.id;
  const isAdmin = user.roles.includes('ADMIN');
  if (!isOwner && !isAdmin) { set.status = 403; return { success: false, error: 'Forbidden.' }; }

  const { title, description, coverImagePath } = body;
  const updates: Record<string, any> = { updatedAt: new Date() };
  if (title !== undefined) updates.title = title;
  if (description !== undefined) updates.description = description;
  if (coverImagePath !== undefined) updates.coverImagePath = coverImagePath;
  // Editing a published course sends it back for re-review, same as a fresh
  // course - the publish gate applies to every content change, not just creation.
  if ((title !== undefined || description !== undefined) && course.status === 'PUBLISHED' && !isAdmin) {
    updates.status = 'PENDING_REVIEW';
  }
  const [updated] = await db.update(courses).set(updates).where(eq(courses.id, params.courseId)).returning();
  return { success: true, course: updated };
};

export const deleteCourse = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) { set.status = 401; return { success: false, error: 'Unauthorized' }; }
  const rows = await db.select().from(courses).where(eq(courses.id, params.courseId)).limit(1);
  if (rows.length === 0) { set.status = 404; return { success: false, error: 'Course not found.' }; }
  if (rows[0].ownerId !== user.id && !user.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden.' }; }
  await db.delete(courses).where(eq(courses.id, params.courseId));
  return { success: true };
};

export const submitCourseForReview = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) { set.status = 401; return { success: false, error: 'Unauthorized' }; }
  const rows = await db.select().from(courses).where(eq(courses.id, params.courseId)).limit(1);
  if (rows.length === 0) { set.status = 404; return { success: false, error: 'Course not found.' }; }
  if (rows[0].ownerId !== user.id && !user.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden.' }; }
  const [updated] = await db.update(courses).set({ status: 'PENDING_REVIEW', updatedAt: new Date() })
    .where(eq(courses.id, params.courseId)).returning();

  try {
    const adminRows = await db.select({ id: admins.id }).from(admins);
    if (adminRows.length > 0) {
      await createBulkNotifications(adminRows.map((a) => a.id), {
        category: 'SYSTEM',
        type: 'COURSE_SUBMITTED',
        title: 'Course submitted for review',
        message: `"${updated.title}" is ready to publish.`,
        metadata: { courseId: updated.id, action: 'OPEN_COURSE_REVIEW' },
      });
    }
  } catch (err) {
    console.error('Error notifying admins of course submission:', err);
  }

  return { success: true, course: updated };
};

// ── Teacher/Admin: modules + episodes ────────────────────────────────────────

async function assertCourseOwnerOrAdmin(courseId: string, user: any) {
  const rows = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (rows.length === 0) return { ok: false as const, status: 404, error: 'Course not found.' };
  if (rows[0].ownerId !== user.id && !user.roles.includes('ADMIN')) return { ok: false as const, status: 403, error: 'Forbidden.' };
  return { ok: true as const, course: rows[0] };
}

export const createModule = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) { set.status = 401; return { success: false, error: 'Unauthorized' }; }
  const check = await assertCourseOwnerOrAdmin(params.courseId, user);
  if (!check.ok) { set.status = check.status; return { success: false, error: check.error }; }
  const { title } = body;
  if (!title) { set.status = 400; return { success: false, error: 'title is required.' }; }
  const existing = await db.select().from(courseModules).where(eq(courseModules.courseId, params.courseId));
  const [row] = await db.insert(courseModules).values({ courseId: params.courseId, title, sortOrder: existing.length }).returning();
  return { success: true, module: row };
};

export const deleteModule = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) { set.status = 401; return { success: false, error: 'Unauthorized' }; }
  const modRows = await db.select().from(courseModules).where(eq(courseModules.id, params.moduleId)).limit(1);
  if (modRows.length === 0) { set.status = 404; return { success: false, error: 'Module not found.' }; }
  const check = await assertCourseOwnerOrAdmin(modRows[0].courseId, user);
  if (!check.ok) { set.status = check.status; return { success: false, error: check.error }; }
  await db.delete(courseModules).where(eq(courseModules.id, params.moduleId));
  return { success: true };
};

export const generateEpisodeUploadUrl = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || (!user.roles.includes('TEACHER') && !user.roles.includes('ADMIN'))) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const modRows = await db.select().from(courseModules).where(eq(courseModules.id, params.moduleId)).limit(1);
  if (modRows.length === 0) { set.status = 404; return { success: false, error: 'Module not found.' }; }
  const check = await assertCourseOwnerOrAdmin(modRows[0].courseId, user);
  if (!check.ok) { set.status = check.status; return { success: false, error: check.error }; }

  const { fileName } = body;
  if (!fileName) { set.status = 400; return { success: false, error: 'fileName is required.' }; }
  const nameCheck = validateVideoName(fileName);
  if (!nameCheck.ok) { set.status = 400; return { success: false, error: nameCheck.error }; }

  const uploadData = await generateUploadUrl(fileName, 'course-episodes');
  if (!uploadData) { set.status = 500; return { success: false, error: 'Failed to generate upload URL.' }; }
  return { success: true, uploadUrl: uploadData.signedUrl, path: uploadData.path };
};

export const createEpisode = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) { set.status = 401; return { success: false, error: 'Unauthorized' }; }
  const modRows = await db.select().from(courseModules).where(eq(courseModules.id, params.moduleId)).limit(1);
  if (modRows.length === 0) { set.status = 404; return { success: false, error: 'Module not found.' }; }
  const check = await assertCourseOwnerOrAdmin(modRows[0].courseId, user);
  if (!check.ok) { set.status = check.status; return { success: false, error: check.error }; }

  const { title, description, videoPath, durationSeconds } = body;
  if (!title || !videoPath) { set.status = 400; return { success: false, error: 'title and videoPath are required.' }; }
  const existing = await db.select().from(courseEpisodes).where(eq(courseEpisodes.moduleId, params.moduleId));
  const [row] = await db.insert(courseEpisodes).values({
    moduleId: params.moduleId, title, description: description || null, videoPath,
    durationSeconds: durationSeconds || null, sortOrder: existing.length,
  }).returning();
  return { success: true, episode: row };
};

export const deleteEpisode = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) { set.status = 401; return { success: false, error: 'Unauthorized' }; }
  const epRows = await db.select().from(courseEpisodes).where(eq(courseEpisodes.id, params.episodeId)).limit(1);
  if (epRows.length === 0) { set.status = 404; return { success: false, error: 'Episode not found.' }; }
  const modRows = await db.select().from(courseModules).where(eq(courseModules.id, epRows[0].moduleId)).limit(1);
  const check = await assertCourseOwnerOrAdmin(modRows[0].courseId, user);
  if (!check.ok) { set.status = check.status; return { success: false, error: check.error }; }
  await db.delete(courseEpisodes).where(eq(courseEpisodes.id, params.episodeId));
  return { success: true };
};

// ── Shared detail read (owner/admin get full tree incl. drafts; student needs published) ──

async function getCourseTree(courseId: string) {
  const modules = await db.select().from(courseModules).where(eq(courseModules.courseId, courseId)).orderBy(asc(courseModules.sortOrder));
  const out = [];
  for (const m of modules) {
    const episodes = await db.select().from(courseEpisodes).where(eq(courseEpisodes.moduleId, m.id)).orderBy(asc(courseEpisodes.sortOrder));
    const signedEpisodes = await Promise.all(episodes.map(async (e) => ({ ...e, videoUrl: await signRecordingUrl(e.videoPath) })));
    out.push({ ...m, episodes: signedEpisodes });
  }
  return out;
}

export const getCourseDetail = async ({ headers, params, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user) { set.status = 401; return { success: false, error: 'Unauthorized' }; }
  const rows = await db.select().from(courses).where(eq(courses.id, params.courseId)).limit(1);
  if (rows.length === 0) { set.status = 404; return { success: false, error: 'Course not found.' }; }
  const course = rows[0];
  const isOwner = course.ownerId === user.id;
  const isAdmin = user.roles.includes('ADMIN');

  if (!isOwner && !isAdmin) {
    if (course.status !== 'PUBLISHED') { set.status = 403; return { success: false, error: 'This course is not published yet.' }; }
    if (!(await isStudentInBatch(course.batchId, user.id))) { set.status = 403; return { success: false, error: 'Forbidden: not enrolled in this batch.' }; }
  }

  const modules = await getCourseTree(course.id);
  return { success: true, course: { ...course, coverImageUrl: await signRecordingUrl(course.coverImagePath) }, modules };
};

// ── Teacher: own authored courses ────────────────────────────────────────────

export const getTeacherCourses = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) { set.status = 403; return { success: false, error: 'Unauthorized.' }; }
  const rows = await db.select({
    id: courses.id, batchId: courses.batchId, title: courses.title, description: courses.description,
    coverImagePath: courses.coverImagePath, status: courses.status, createdAt: courses.createdAt,
    batchName: batches.name,
  }).from(courses).innerJoin(batches, eq(courses.batchId, batches.id))
    .where(eq(courses.ownerId, user.id)).orderBy(desc(courses.createdAt));
  const out = await Promise.all(rows.map(async (c) => ({ ...c, coverImageUrl: await signRecordingUrl(c.coverImagePath) })));
  return { success: true, courses: out };
};

export const getTeacherBatchOptionsForCourses = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('TEACHER')) { set.status = 403; return { success: false, error: 'Unauthorized.' }; }
  const rows = await db.select({ id: batches.id, name: batches.name, subject: batches.subject })
    .from(batches).where(and(eq(batches.teacherId, user.id), eq(batches.isDeleted, false)));
  return { success: true, batches: rows };
};

// ── Student: unified "My Courses" (published courses for enrolled batches) ──

export const getStudentCourses = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) { set.status = 403; return { success: false, error: 'Unauthorized.' }; }
  const myBatchIds = (await db.select({ batchId: batchStudents.batchId }).from(batchStudents).where(eq(batchStudents.studentId, user.id))).map((r) => r.batchId);
  if (myBatchIds.length === 0) return { success: true, courses: [] };

  const rows = await db.select({
    id: courses.id, batchId: courses.batchId, title: courses.title, description: courses.description,
    coverImagePath: courses.coverImagePath, ownerType: courses.ownerType, createdAt: courses.createdAt,
    batchName: batches.name, teacherName: users.fullName,
  }).from(courses)
    .innerJoin(batches, eq(courses.batchId, batches.id))
    .leftJoin(users, eq(courses.ownerId, users.id))
    .where(eq(courses.status, 'PUBLISHED'));

  const mine = rows.filter((c) => myBatchIds.includes(c.batchId));
  const out = await Promise.all(mine.map(async (c) => {
    const modules = await db.select().from(courseModules).where(eq(courseModules.courseId, c.id));
    let episodeCount = 0;
    for (const m of modules) {
      episodeCount += (await db.select().from(courseEpisodes).where(eq(courseEpisodes.moduleId, m.id))).length;
    }
    return { ...c, coverImageUrl: await signRecordingUrl(c.coverImagePath), moduleCount: modules.length, episodeCount };
  }));
  return { success: true, courses: out };
};

// ── Admin: publish-gate review queue ─────────────────────────────────────────

export const getAdminCourseReviewQueue = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden: Admin only.' }; }
  const rows = await db.select({
    id: courses.id, batchId: courses.batchId, title: courses.title, description: courses.description,
    coverImagePath: courses.coverImagePath, status: courses.status, ownerType: courses.ownerType,
    createdAt: courses.createdAt, batchName: batches.name, ownerName: users.fullName,
  }).from(courses)
    .innerJoin(batches, eq(courses.batchId, batches.id))
    .leftJoin(users, eq(courses.ownerId, users.id))
    .orderBy(desc(courses.createdAt));
  const out = await Promise.all(rows.map(async (c) => ({ ...c, coverImageUrl: await signRecordingUrl(c.coverImagePath) })));
  return { success: true, courses: out };
};

export const reviewCourseAdmin = async ({ headers, params, body, set }: any) => {
  const admin = await verifyToken(headers['authorization']);
  if (!admin || !admin.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden: Admin only.' }; }
  const { decision, reviewNote } = body;
  if (!['PUBLISHED', 'REJECTED'].includes(decision)) { set.status = 400; return { success: false, error: 'decision must be PUBLISHED or REJECTED.' }; }
  const rows = await db.select().from(courses).where(eq(courses.id, params.courseId)).limit(1);
  if (rows.length === 0) { set.status = 404; return { success: false, error: 'Course not found.' }; }
  const [updated] = await db.update(courses).set({
    status: decision, reviewNote: reviewNote || null, reviewedBy: admin.id, reviewedAt: new Date(), updatedAt: new Date(),
  }).where(eq(courses.id, params.courseId)).returning();

  try {
    await createNotification({
      userId: rows[0].ownerId,
      category: 'SYSTEM',
      type: 'COURSE_REVIEWED',
      title: decision === 'PUBLISHED' ? 'Course published' : 'Course changes requested',
      message: reviewNote || `"${updated.title}" is now ${decision.toLowerCase()}.`,
      metadata: { courseId: updated.id },
    });
  } catch (err) {
    console.error('Error sending course-reviewed notification:', err);
  }

  return { success: true, course: updated };
};
