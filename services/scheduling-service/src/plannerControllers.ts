import { db } from '../../shared/db';
import { academicSessions, batches, teachingPlans, topics, users } from '../../shared/schema';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { invalidateCachePattern } from '../../shared/redis';
import { addDays, dateRange, daysBetween, HttpError, oneOf, requiredText, route, text } from './http';
import { generateBatchSchedule } from './preferenceControllers';

const SCOPES = ['YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY'] as const;
const STATUSES = ['PLANNED', 'IN_PROGRESS', 'DONE'] as const;

// ── Teacher: plans and work log ─────────────────────────────────────────────

function planFilter(query: any) {
  return and(
    query.scope ? eq(teachingPlans.scope, oneOf(query.scope, SCOPES, 'Scope')) : undefined,
    query.from ? gte(teachingPlans.endDate, query.from) : undefined,
    query.to ? lte(teachingPlans.startDate, query.to) : undefined,
    query.batchId ? eq(teachingPlans.batchId, query.batchId) : undefined,
  );
}

export const getMyPlans = route(['TEACHER'], async ({ user, query }) => {
  const rows = await db.select({ plan: teachingPlans, batchName: batches.name }).from(teachingPlans).innerJoin(batches, eq(batches.id, teachingPlans.batchId))
    .where(and(eq(teachingPlans.teacherId, user.id), planFilter(query))).orderBy(asc(teachingPlans.startDate));
  return { plans: rows.map((r) => ({ ...r.plan, batchName: r.batchName })) };
});

export const listPlansAdmin = route(['ADMIN'], async ({ query }) => {
  const rows = await db.select({ plan: teachingPlans, batchName: batches.name, teacherName: users.fullName }).from(teachingPlans)
    .innerJoin(batches, eq(batches.id, teachingPlans.batchId)).innerJoin(users, eq(users.id, teachingPlans.teacherId))
    .where(planFilter(query)).orderBy(desc(teachingPlans.startDate)).limit(1000);
  return { plans: rows.map((r) => ({ ...r.plan, batchName: r.batchName, teacherName: r.teacherName })) };
});

/** A teacher may plan for a batch they lead or have a weekly slot in. */
async function assertTeaches(teacherId: string, batchId: string) {
  const [b] = await db.select({ teacherId: batches.teacherId, availability: batches.availability }).from(batches).where(and(eq(batches.id, batchId), eq(batches.isDeleted, false))).limit(1);
  if (!b || (b.teacherId !== teacherId && !b.availability.includes(teacherId))) throw new HttpError(403, 'Choose one of your own batches.');
}

export const createPlan = route(['TEACHER'], async ({ user, body }) => {
  const batchId = requiredText(body.batchId, 'Batch');
  const values = { ...dateRange(body), scope: oneOf(body.scope, SCOPES, 'Scope'), title: requiredText(body.title, 'Title'), details: text(body.details, 'Details', { max: 5000 }) };
  await assertTeaches(user.id, batchId);
  const [plan] = await db.insert(teachingPlans).values({ teacherId: user.id, batchId, ...values }).returning();
  return { plan };
});

/** Copies some of a teacher's own plans from one period into another. A plan keeps its
 * place in the period, and one that filled the old period fills the new one. */
export const copyPlans = route(['TEACHER'], async ({ user, body }) => {
  const planIds = Array.isArray(body.planIds) ? [...new Set(body.planIds.map(String))] as string[] : [];
  if (!planIds.length) throw new HttpError(400, 'Choose at least one plan to copy.');
  if (planIds.length > 200) throw new HttpError(400, 'Copy up to 200 plans at a time.');
  const from = dateRange(body.from ?? {}), to = dateRange(body.to ?? {});
  if (from.startDate === to.startDate) throw new HttpError(400, 'Choose a different period to copy from.');
  const into = text(body.batchId, 'Batch');
  const plans = await db.select().from(teachingPlans).where(and(inArray(teachingPlans.id, planIds), eq(teachingPlans.teacherId, user.id)));
  if (plans.length !== planIds.length) throw new HttpError(404, 'Some of these plans no longer exist. Close this and try again.');
  for (const batchId of new Set(plans.map((p) => into ?? p.batchId))) {
    try { await assertTeaches(user.id, batchId); }
    catch (err) { throw err instanceof HttpError && !into ? new HttpError(403, 'You no longer teach one of these batches. Choose the batch to copy into.') : err; }
  }
  const place = (day: string) => { const d = addDays(to.startDate, daysBetween(from.startDate, day)); return d < to.startDate ? to.startDate : d > to.endDate ? to.endDate : d; };
  const wanted = plans.map((p) => ({ teacherId: user.id, batchId: into ?? p.batchId, scope: p.scope, title: p.title, details: p.details, startDate: place(p.startDate), endDate: p.endDate >= from.endDate ? to.endDate : place(p.endDate) }));
  const key = (p: { batchId: string; scope: string; title: string; startDate: string }) => `${p.batchId}|${p.scope}|${p.startDate}|${p.title}`;
  const copied = await db.transaction(async (tx) => {
    // One copy at a time per teacher, so a double tap cannot copy twice.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`copy-plans:${user.id}`}))`);
    const have = new Set((await tx.select().from(teachingPlans).where(and(eq(teachingPlans.teacherId, user.id), gte(teachingPlans.startDate, to.startDate), lte(teachingPlans.startDate, to.endDate)))).map(key));
    const fresh = wanted.filter((p) => !have.has(key(p)) && have.add(key(p)));
    if (fresh.length) await tx.insert(teachingPlans).values(fresh);
    return fresh.length;
  });
  return { copied, skipped: wanted.length - copied };
});

export const updatePlan = route(['TEACHER'], async ({ user, params, body }) => {
  const [current] = await db.select().from(teachingPlans).where(and(eq(teachingPlans.id, params.id), eq(teachingPlans.teacherId, user.id))).limit(1);
  if (!current) throw new HttpError(404, 'Plan not found.');
  const next = { ...current, ...body };
  const status = oneOf(next.status, STATUSES, 'Status');
  const [plan] = await db.update(teachingPlans).set({
    ...dateRange(next), title: requiredText(next.title, 'Title'), details: text(next.details, 'Details', { max: 5000 }),
    status, completionNote: text(next.completionNote, 'Completion note', { max: 1000 }),
    completedAt: status === 'DONE' ? current.completedAt ?? new Date() : null, updatedAt: new Date(),
  }).where(eq(teachingPlans.id, current.id)).returning();
  return { plan };
});

export const deletePlan = route(['TEACHER'], async ({ user, params }) => {
  const gone = await db.delete(teachingPlans).where(and(eq(teachingPlans.id, params.id), eq(teachingPlans.teacherId, user.id))).returning({ id: teachingPlans.id });
  if (!gone.length) throw new HttpError(404, 'Plan not found.');
  return {};
});

// ── Admin: academic sessions ────────────────────────────────────────────────

export async function getSessionsPublic() {
  return { success: true, sessions: await db.select().from(academicSessions).orderBy(desc(academicSessions.startDate)) };
}

export const listSessionsAdmin = route(['ADMIN'], async () => {
  const rows = await db.select({ s: academicSessions, batchCount: sql<number>`count(${batches.id})::int` }).from(academicSessions)
    .leftJoin(batches, and(eq(batches.academicSessionId, academicSessions.id), eq(batches.isDeleted, false))).groupBy(academicSessions.id).orderBy(desc(academicSessions.startDate));
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(batches).where(and(eq(batches.isDeleted, false), sql`${batches.academicSessionId} is null`));
  return { sessions: rows.map((r) => ({ ...r.s, batchCount: r.batchCount })), unassignedBatches: n };
});

export const saveSessionAdmin = route(['ADMIN'], async ({ params, body }) => {
  const values = { name: requiredText(body.name, 'Name', 40), ...dateRange(body), isCurrent: !!body.isCurrent };
  const session = await db.transaction(async (tx) => {
    if (values.isCurrent) await tx.update(academicSessions).set({ isCurrent: false }).where(eq(academicSessions.isCurrent, true));
    const [row] = params.id
      ? await tx.update(academicSessions).set(values).where(eq(academicSessions.id, params.id)).returning()
      : await tx.insert(academicSessions).values(values).returning();
    if (!row) throw new HttpError(404, 'Session not found.');
    return row;
  });
  return { session };
});

export const deleteSessionAdmin = route(['ADMIN'], async ({ params }) => {
  const [used] = await db.select({ id: batches.id }).from(batches).where(eq(batches.academicSessionId, params.id)).limit(1);
  if (used) throw new HttpError(409, 'This session still has batches in it.');
  await db.delete(academicSessions).where(eq(academicSessions.id, params.id));
  return {};
});

/** Puts batches created before sessions existed into one, so they can be copied. */
export const assignBatchesToSession = route(['ADMIN'], async ({ params }) => {
  const rows = await db.update(batches).set({ academicSessionId: params.id }).where(and(eq(batches.isDeleted, false), sql`${batches.academicSessionId} is null`)).returning({ id: batches.id });
  return { assigned: rows.length };
});

/** Year-to-year copy: batches (without students), their syllabus, teaching plans
 * with dates shifted by the gap between the two sessions, and optionally the
 * class timetable. Batches already copied are skipped, so it is safe to re-run. */
export const copySessionAdmin = route(['ADMIN'], async ({ params, body }) => {
  const sourceId = requiredText(body.sourceSessionId, 'Source session');
  if (sourceId === params.id) throw new HttpError(400, 'Choose a different session to copy from.');
  const sessions = await db.select().from(academicSessions).where(inArray(academicSessions.id, [sourceId, params.id]));
  const source = sessions.find((s) => s.id === sourceId);
  const target = sessions.find((s) => s.id === params.id);
  if (!source || !target) throw new HttpError(404, 'Session not found.');
  const shift = daysBetween(source.startDate, target.startDate);

  const [from, existing] = await Promise.all([
    db.select().from(batches).where(and(eq(batches.academicSessionId, source.id), eq(batches.isDeleted, false))),
    db.select({ name: batches.name, cohortId: batches.cohortId }).from(batches).where(and(eq(batches.academicSessionId, target.id), eq(batches.isDeleted, false))),
  ]);
  const have = new Set(existing.map((b) => `${b.cohortId}|${b.name}`));
  const toCopy = from.filter((b) => !have.has(`${b.cohortId}|${b.name}`));

  const counts = { batches: 0, topics: 0, plans: 0 };
  const created = await db.transaction(async (tx) => {
    const out: (typeof batches.$inferSelect)[] = [];
    for (const { id: oldId, createdAt: _c, updatedAt: _u, ...b } of toCopy) {
      const [copy] = await tx.insert(batches).values({ ...b, academicSessionId: target.id, startDate: new Date(`${target.startDate}T00:00:00Z`), endDate: new Date(`${target.endDate}T00:00:00Z`) }).returning();
      out.push(copy);
      counts.batches++;
      if (body.syllabus !== false) {
        const rows = await tx.select().from(topics).where(eq(topics.batchId, oldId));
        if (rows.length) await tx.insert(topics).values(rows.map((t) => ({ batchId: copy.id, title: t.title, sortOrder: t.sortOrder })));
        counts.topics += rows.length;
      }
      if (body.plans !== false) {
        const rows = await tx.select().from(teachingPlans).where(eq(teachingPlans.batchId, oldId));
        if (rows.length) await tx.insert(teachingPlans).values(rows.map((p) => ({ teacherId: p.teacherId, batchId: copy.id, scope: p.scope, title: p.title, details: p.details, startDate: addDays(p.startDate, shift), endDate: addDays(p.endDate, shift) })));
        counts.plans += rows.length;
      }
    }
    return out;
  });

  const scheduleErrors: string[] = [];
  if (body.timetable) {
    for (const b of created) {
      try {
        await generateBatchSchedule(JSON.parse(b.availability || '{}'), b.id, b.teacherId, b.name, b.startDate!, b.endDate, b.recordingEnabled, b.recordingExpiryDays, b.studentCamEnabled, b.studentMicEnabled, b.studentScreenshareEnabled, b.recordingMode, b.whiteboardMode);
      } catch (err) { console.error(`[Copy] Timetable failed for batch ${b.id}:`, err); scheduleErrors.push(b.name); }
    }
    await invalidateCachePattern('schedule:*');
  }
  return { copied: counts, skipped: from.length - toCopy.length, scheduleErrors };
});
