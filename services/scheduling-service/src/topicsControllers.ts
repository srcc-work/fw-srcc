import { db } from '../../shared/db';
import { batches, classes, topics, classTopicsCovered, users } from '../../shared/schema';
import { eq, and, inArray, asc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';

// Course Plans (CLAUDE.md admin IA "Batches & Course Plans", locked) - a
// structured per-subject topic/chapter tracker with a completion flag per
// class taught. `batches` rows are subject-slots (own teacherId/subject),
// so topics are scoped to batchId. Completion is row-presence in
// classTopicsCovered, not a boolean column - see schema.ts comment.

// ── Admin: manage a batch's topic list (the syllabus) ───────────────────────

export async function getBatchTopicsAdmin({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden: Admin only.' }; }
    const rows = await db.select().from(topics).where(eq(topics.batchId, params.batchId)).orderBy(asc(topics.sortOrder), asc(topics.createdAt));
    return { success: true, topics: rows };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function createTopicAdmin({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden: Admin only.' }; }
    const title: string = (body?.title || '').trim();
    if (!title) { set.status = 400; return { success: false, error: 'title is required.' }; }
    const batchRows = await db.select().from(batches).where(eq(batches.id, params.batchId)).limit(1);
    if (batchRows.length === 0) { set.status = 404; return { success: false, error: 'Batch not found.' }; }
    const existing = await db.select().from(topics).where(eq(topics.batchId, params.batchId));
    const [created] = await db.insert(topics).values({
      batchId: params.batchId,
      title,
      sortOrder: existing.length,
    }).returning();
    return { success: true, topic: created };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function updateTopicAdmin({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden: Admin only.' }; }
    const rows = await db.select().from(topics).where(eq(topics.id, params.topicId)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Topic not found.' }; }
    const update: Record<string, any> = { updatedAt: new Date() };
    if (typeof body?.title === 'string' && body.title.trim()) update.title = body.title.trim();
    if (typeof body?.sortOrder === 'number') update.sortOrder = body.sortOrder;
    const [updated] = await db.update(topics).set(update).where(eq(topics.id, params.topicId)).returning();
    return { success: true, topic: updated };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function deleteTopicAdmin({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden: Admin only.' }; }
    await db.delete(topics).where(eq(topics.id, params.topicId));
    return { success: true };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ── Teacher: pick one of their own classes (from useTeacher()'s existing
// classes list, no separate endpoint needed), mark topics covered ─────────

// Topics for the batch that owns this class, each flagged with whether this
// specific class has covered it.
export async function getClassTopics({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const classRows = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRows.length === 0) { set.status = 404; return { success: false, error: 'Class not found.' }; }
    const classInfo = classRows[0];
    if (!user.roles.includes('ADMIN') && classInfo.teacherId !== user.id) { set.status = 403; return { success: false, error: 'Forbidden: not your class.' }; }
    if (!classInfo.batchId) return { success: true, topics: [] };

    const [topicRows, coveredRows] = await Promise.all([
      db.select().from(topics).where(eq(topics.batchId, classInfo.batchId)).orderBy(asc(topics.sortOrder), asc(topics.createdAt)),
      db.select().from(classTopicsCovered).where(eq(classTopicsCovered.classId, params.classId)),
    ]);
    const coveredByTopic = new Map(coveredRows.map((r) => [r.topicId, r]));
    const out = topicRows.map((t) => ({
      id: t.id, title: t.title, sortOrder: t.sortOrder,
      covered: coveredByTopic.has(t.id),
      markedAt: coveredByTopic.get(t.id)?.markedAt ?? null,
    }));
    return { success: true, topics: out };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Toggle: insert if not covered, delete if already covered. Returns the new
// covered state so the client doesn't need a separate refetch to reconcile.
export async function toggleClassTopicCovered({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const classRows = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRows.length === 0) { set.status = 404; return { success: false, error: 'Class not found.' }; }
    const classInfo = classRows[0];
    if (!user.roles.includes('ADMIN') && classInfo.teacherId !== user.id) { set.status = 403; return { success: false, error: 'Forbidden: not your class.' }; }

    const topicRows = await db.select().from(topics).where(eq(topics.id, params.topicId)).limit(1);
    if (topicRows.length === 0) { set.status = 404; return { success: false, error: 'Topic not found.' }; }
    if (topicRows[0].batchId !== classInfo.batchId) { set.status = 400; return { success: false, error: 'Topic does not belong to this class\'s batch.' }; }

    const existing = await db.select().from(classTopicsCovered)
      .where(and(eq(classTopicsCovered.classId, params.classId), eq(classTopicsCovered.topicId, params.topicId)));

    if (existing.length > 0) {
      await db.delete(classTopicsCovered).where(eq(classTopicsCovered.id, existing[0].id));
      return { success: true, covered: false };
    } else {
      await db.insert(classTopicsCovered).values({ classId: params.classId, topicId: params.topicId, markedBy: user.id });
      return { success: true, covered: true };
    }
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ── Student: read-only progress view for "My Courses" ──────────────────────

// A topic is "covered" for the student's overall tracker if it's been
// covered in at least one class of that batch (a batch can re-teach a topic
// across multiple classes; any single completion counts as covered).
export async function getStudentBatchTopics({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('STUDENT') && !user.roles.includes('ADMIN')) { set.status = 403; return { success: false, error: 'Forbidden.' }; }

    const topicRows = await db.select().from(topics).where(eq(topics.batchId, params.batchId)).orderBy(asc(topics.sortOrder), asc(topics.createdAt));
    if (topicRows.length === 0) return { success: true, topics: [] };

    const batchClassIds = (await db.select({ id: classes.id }).from(classes).where(eq(classes.batchId, params.batchId))).map((r) => r.id);
    const coveredRows = batchClassIds.length === 0 ? [] : await db.select().from(classTopicsCovered).where(inArray(classTopicsCovered.classId, batchClassIds));

    const earliestByTopic = new Map<string, Date>();
    for (const r of coveredRows) {
      const prev = earliestByTopic.get(r.topicId);
      if (!prev || r.markedAt < prev) earliestByTopic.set(r.topicId, r.markedAt);
    }

    const out = topicRows.map((t) => ({
      id: t.id, title: t.title, sortOrder: t.sortOrder,
      covered: earliestByTopic.has(t.id),
      coveredAt: earliestByTopic.get(t.id) ?? null,
    }));
    return { success: true, topics: out };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
