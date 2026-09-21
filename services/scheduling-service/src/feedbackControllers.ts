import { db } from '../../shared/db';
import { classFeedback, classes, batches, users } from '../../shared/schema';
import { eq, and, desc, avg, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { isStudentInBatch } from './batchAccess';

// ── Student: classes eligible for feedback (own, past, not yet rated) ───────

export const getStudentFeedbackQueue = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }

  const past = await db.select({
    id: classes.id,
    title: classes.title,
    scheduledFor: classes.scheduledFor,
    teacherId: classes.teacherId,
    teacherName: classes.teacherName,
    batchId: classes.batchId,
  })
    .from(classes)
    .innerJoin(batches, eq(classes.batchId, batches.id))
    .where(and(
      eq(batches.isDeleted, false),
      sql`${classes.status} = 'COMPLETED'`,
    ))
    .orderBy(desc(classes.scheduledFor))
    .limit(200);

  // Filter down to classes this student was actually enrolled in (via batch roster).
  const eligible: typeof past = [];
  for (const c of past) {
    if (c.batchId && (await isStudentInBatch(c.batchId, user.id))) eligible.push(c);
  }

  const rated = await db.select({ classId: classFeedback.classId })
    .from(classFeedback).where(eq(classFeedback.studentId, user.id));
  const ratedIds = new Set(rated.map((r) => r.classId));

  const pending = eligible.filter((c) => !ratedIds.has(c.id)).slice(0, 30);

  const history = await db.select({
    id: classFeedback.id,
    classId: classFeedback.classId,
    clarityRating: classFeedback.clarityRating,
    paceRating: classFeedback.paceRating,
    doubtResolutionRating: classFeedback.doubtResolutionRating,
    engagementRating: classFeedback.engagementRating,
    comment: classFeedback.comment,
    isAnonymous: classFeedback.isAnonymous,
    createdAt: classFeedback.createdAt,
    classTitle: classes.title,
    teacherName: classes.teacherName,
  })
    .from(classFeedback)
    .innerJoin(classes, eq(classFeedback.classId, classes.id))
    .where(eq(classFeedback.studentId, user.id))
    .orderBy(desc(classFeedback.createdAt));

  return { success: true, pending, history };
};

// ── Student: submit feedback for one class ───────────────────────────────────

export const submitClassFeedback = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { classId, clarityRating, paceRating, doubtResolutionRating, engagementRating, comment, isAnonymous } = body;
  if (!classId || !clarityRating || !paceRating || !doubtResolutionRating || !engagementRating) {
    set.status = 400;
    return { success: false, error: 'classId and all 4 ratings are required.' };
  }
  for (const r of [clarityRating, paceRating, doubtResolutionRating, engagementRating]) {
    if (typeof r !== 'number' || r < 1 || r > 5) {
      set.status = 400;
      return { success: false, error: 'Ratings must be integers 1-5.' };
    }
  }

  const classRows = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  if (classRows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Class not found.' };
  }
  const cls = classRows[0];
  if (!cls.batchId || !(await isStudentInBatch(cls.batchId, user.id))) {
    set.status = 403;
    return { success: false, error: 'Forbidden: you were not enrolled in this class.' };
  }

  try {
    const [row] = await db.insert(classFeedback).values({
      classId,
      studentId: user.id,
      teacherId: cls.teacherId,
      batchId: cls.batchId,
      clarityRating,
      paceRating,
      doubtResolutionRating,
      engagementRating,
      comment: comment || null,
      isAnonymous: !!isAnonymous,
    }).returning();
    return { success: true, feedback: row };
  } catch (err: any) {
    if (err.message?.includes('unique') || err.message?.includes('duplicate')) {
      set.status = 400;
      return { success: false, error: 'You already submitted feedback for this class.' };
    }
    set.status = 500;
    return { success: false, error: 'Failed to save feedback.' };
  }
};

// ── Admin: aggregated ratings per teacher ────────────────────────────────────

export const getAdminTeacherRatings = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }

  const rows = await db.select({
    teacherId: classFeedback.teacherId,
    teacherName: users.fullName,
    avgClarity: avg(classFeedback.clarityRating),
    avgPace: avg(classFeedback.paceRating),
    avgDoubtResolution: avg(classFeedback.doubtResolutionRating),
    avgEngagement: avg(classFeedback.engagementRating),
    count: sql<number>`count(*)::int`,
  })
    .from(classFeedback)
    .innerJoin(users, eq(classFeedback.teacherId, users.id))
    .groupBy(classFeedback.teacherId, users.fullName);

  return { success: true, teachers: rows };
};
