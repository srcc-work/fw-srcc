import { db } from '../../shared/db';
import { admins, batches, batchStudents, classAdjustments, classes, teacherLeaves, teachers, timetables, users } from '../../shared/schema';
import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { createBulkNotifications, createNotification } from '../../shared/notificationHelper';
import { invalidateCachePattern } from '../../shared/redis';
import { addDays, dateRange, hhmm, HttpError, isoDate, istDate, istInstant, oneOf, requiredText, route, text, todayIST } from './http';

const when = (d: Date) => d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const leaveWindow = (l: { startDate: string; endDate: string }) => [istInstant(l.startDate), istInstant(addDays(l.endDate, 1))] as const;

/** Upcoming classes that fall inside each leave and still belong to that teacher. */
async function withAffectedClasses(rows: (typeof teacherLeaves.$inferSelect & { teacherName: string })[]) {
  return Promise.all(rows.map(async (l) => {
    if (l.status !== 'PENDING' && l.status !== 'APPROVED') return { ...l, classes: [] };
    const [from, to] = leaveWindow(l);
    return {
      ...l,
      classes: await db.select({ id: classes.id, title: classes.title, scheduledFor: classes.scheduledFor, duration: classes.duration }).from(classes)
        .leftJoin(batches, eq(batches.id, classes.batchId))
        .where(and(eq(classes.teacherId, l.teacherId), gte(classes.scheduledFor, from), lt(classes.scheduledFor, to),
          inArray(classes.status, ['PENDING', 'APPROVED']), or(isNull(batches.id), eq(batches.isDeleted, false))))
        .orderBy(asc(classes.scheduledFor)),
    };
  }));
}

// ── Teacher ─────────────────────────────────────────────────────────────────

export const getMyLeaves = route(['TEACHER'], async ({ user }) => {
  const rows = await db.select().from(teacherLeaves).where(eq(teacherLeaves.teacherId, user.id)).orderBy(desc(teacherLeaves.startDate));
  return { leaves: await withAffectedClasses(rows.map((r) => ({ ...r, teacherName: user.fullName }))) };
});

export const requestLeave = route(['TEACHER'], async ({ user, body }) => {
  const range = dateRange(body);
  if (range.startDate < todayIST()) throw new HttpError(400, 'Leave cannot start in the past. Ask the office to record it.');
  const reason = requiredText(body.reason, 'Reason', 500);
  const [clash] = await db.select({ id: teacherLeaves.id }).from(teacherLeaves).where(and(
    eq(teacherLeaves.teacherId, user.id), inArray(teacherLeaves.status, ['PENDING', 'APPROVED']),
    lte(teacherLeaves.startDate, range.endDate), gte(teacherLeaves.endDate, range.startDate))).limit(1);
  if (clash) throw new HttpError(409, 'You already have leave covering some of these dates.');
  const [leave] = await db.insert(teacherLeaves).values({ teacherId: user.id, ...range, reason }).returning();
  const adminIds = (await db.select({ id: admins.id }).from(admins)).map((a) => a.id);
  await createBulkNotifications(adminIds, { category: 'SCHEDULE', type: 'LEAVE_REQUESTED', title: 'Leave request', message: `${user.fullName} asked for leave from ${range.startDate} to ${range.endDate}.`, metadata: { leaveId: leave.id } });
  return { leave };
});

export const cancelMyLeave = route(['TEACHER'], async ({ user, params }) => {
  const [leave] = await db.update(teacherLeaves).set({ status: 'CANCELLED' })
    .where(and(eq(teacherLeaves.id, params.id), eq(teacherLeaves.teacherId, user.id), eq(teacherLeaves.status, 'PENDING'))).returning();
  if (!leave) throw new HttpError(409, 'Only a leave request that is still pending can be cancelled.');
  return { leave };
});

// ── Admin ───────────────────────────────────────────────────────────────────

export const listLeavesAdmin = route(['ADMIN'], async () => {
  const rows = await db.select({ l: teacherLeaves, teacherName: users.fullName }).from(teacherLeaves)
    .innerJoin(users, eq(users.id, teacherLeaves.teacherId)).orderBy(desc(teacherLeaves.createdAt)).limit(300);
  return { leaves: await withAffectedClasses(rows.map((r) => ({ ...r.l, teacherName: r.teacherName }))) };
});

export const reviewLeaveAdmin = route(['ADMIN'], async ({ user, params, body }) => {
  const status = oneOf(body.decision, ['APPROVED', 'REJECTED'] as const, 'Decision');
  const reviewNote = text(body.reviewNote, 'Note', { max: 500 });
  const [leave] = await db.update(teacherLeaves).set({ status, isPaid: body.isPaid !== false, reviewNote, reviewedBy: user.id, reviewedAt: new Date() })
    .where(and(eq(teacherLeaves.id, params.id), eq(teacherLeaves.status, 'PENDING'))).returning();
  if (!leave) throw new HttpError(409, 'This request has already been decided.');
  await createNotification({
    userId: leave.teacherId, category: 'SCHEDULE', type: 'LEAVE_REVIEWED', title: status === 'APPROVED' ? 'Leave approved' : 'Leave not approved',
    message: `Your leave from ${leave.startDate} to ${leave.endDate} was ${status === 'APPROVED' ? `approved as ${leave.isPaid ? 'paid' : 'unpaid'} leave` : 'not approved'}.${reviewNote ? ` ${reviewNote}` : ''}`,
    metadata: { leaveId: leave.id }, email: true,
  });
  return { leave };
});

const overlaps = (start: Date, end: Date) => sql`${classes.scheduledFor} < ${end.toISOString()}::timestamp and ${classes.scheduledFor} + (${classes.duration} * interval '1 minute') > ${start.toISOString()}::timestamp`;

async function assertTeacherFree(teacherId: string, start: Date, minutes: number, exceptClassId: string) {
  const end = new Date(start.getTime() + minutes * 60_000);
  const [clash] = await db.select({ title: classes.title }).from(classes).leftJoin(batches, eq(batches.id, classes.batchId))
    .where(and(eq(classes.teacherId, teacherId), ne(classes.id, exceptClassId), ne(classes.status, 'COMPLETED'), or(isNull(batches.id), eq(batches.isDeleted, false)), overlaps(start, end))).limit(1);
  if (clash) throw new HttpError(409, `That teacher already has "${clash.title}" at this time.`);
  const day = istDate(start);
  const [away] = await db.select({ id: teacherLeaves.id }).from(teacherLeaves).where(and(eq(teacherLeaves.teacherId, teacherId), eq(teacherLeaves.status, 'APPROVED'), lte(teacherLeaves.startDate, day), gte(teacherLeaves.endDate, day))).limit(1);
  if (away) throw new HttpError(409, 'That teacher is on approved leave on this day.');
}

async function loadUpcoming(classId: string) {
  const [cls] = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  if (!cls) throw new HttpError(404, 'Class not found.');
  if (cls.status !== 'APPROVED' && cls.status !== 'PENDING') throw new HttpError(409, 'Only an upcoming class can be changed.');
  return cls;
}

/** Teachers free at a class's time, for the substitute picker. */
export const getSubstituteOptions = route(['ADMIN'], async ({ params }) => {
  const cls = await loadUpcoming(params.classId);
  const rows = await db.select({ id: teachers.id, fullName: users.fullName, subjectsTaught: teachers.subjectsTaught }).from(teachers)
    .innerJoin(users, eq(users.id, teachers.id)).where(and(isNull(users.deletedAt), ne(teachers.id, cls.teacherId))).orderBy(asc(users.fullName));
  return { teachers: await Promise.all(rows.map(async (t) => {
    try { await assertTeacherFree(t.id, cls.scheduledFor, cls.duration, cls.id); return { ...t, busy: null }; }
    catch (err) { if (err instanceof HttpError) return { ...t, busy: err.message }; throw err; }
  })) };
});

/** One endpoint for both arrangements: hand the class to another teacher, move it
 * to another time (make-up), or both. */
export const adjustClassAdmin = route(['ADMIN'], async ({ user, params, body }) => {
  const cls = await loadUpcoming(params.classId);
  const teacherId: string = body.teacherId || cls.teacherId;
  const moving = !!body.date;
  if (!moving && teacherId === cls.teacherId) throw new HttpError(400, 'Choose another teacher or a new time.');
  const newStart = moving ? istInstant(isoDate(body.date, 'Date'), hhmm(body.startTime, 'Start time')) : cls.scheduledFor;
  if (newStart <= new Date()) throw new HttpError(400, 'The class must be in the future.');

  const [teacher] = await db.select({ name: users.fullName }).from(teachers).innerJoin(users, eq(users.id, teachers.id)).where(and(eq(teachers.id, teacherId), isNull(users.deletedAt))).limit(1);
  if (!teacher) throw new HttpError(404, 'Teacher not found.');
  await assertTeacherFree(teacherId, newStart, cls.duration, cls.id);
  const newEnd = new Date(newStart.getTime() + cls.duration * 60_000);
  if (moving && cls.batchId) {
    const [clash] = await db.select({ title: classes.title }).from(classes).where(and(eq(classes.batchId, cls.batchId), ne(classes.id, cls.id), ne(classes.status, 'COMPLETED'), overlaps(newStart, newEnd))).limit(1);
    if (clash) throw new HttpError(409, `This batch already has "${clash.title}" at that time.`);
  }

  await db.transaction(async (tx) => {
    const [done] = await tx.update(classes).set({ teacherId, teacherName: teacher.name, scheduledFor: newStart })
      .where(and(eq(classes.id, cls.id), inArray(classes.status, ['PENDING', 'APPROVED']))).returning({ id: classes.id });
    if (!done) throw new HttpError(409, 'This class has just started and can no longer be changed.');
    if (moving) {
      const time = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(11, 16);
      await tx.update(timetables).set({
        scheduledDate: newStart, startTime: time(newStart), endTime: time(newEnd),
        dayOfWeek: newStart.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' }).toLowerCase(), updatedAt: new Date(),
      }).where(eq(timetables.classId, cls.id));
    }
    await tx.insert(classAdjustments).values({
      classId: cls.id, leaveId: body.leaveId || null, kind: moving ? 'MAKEUP' : 'SUBSTITUTE',
      originalTeacherId: cls.teacherId, substituteTeacherId: teacherId, previousStart: cls.scheduledFor, newStart, createdBy: user.id,
    });
  });
  await invalidateCachePattern('schedule:*');

  const message = `"${cls.title}" is now on ${when(newStart)} with ${teacher.name}.`;
  const roster = cls.batchId ? await db.select({ id: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, cls.batchId)) : [];
  await createBulkNotifications([...roster.map((r) => r.id), cls.teacherId, teacherId], { category: 'CLASS', type: 'CLASS_UPDATED', title: 'Class changed', message, metadata: { classId: cls.id, batchId: cls.batchId }, email: true });
  return { message };
});

export const listClassAdjustments = route(['ADMIN'], async () => {
  const rows = await db.select({ a: classAdjustments, title: classes.title }).from(classAdjustments).innerJoin(classes, eq(classes.id, classAdjustments.classId)).orderBy(desc(classAdjustments.createdAt)).limit(200);
  const ids = [...new Set(rows.flatMap((r) => [r.a.originalTeacherId, r.a.substituteTeacherId]).filter((x): x is string => !!x))];
  const names = new Map(ids.length ? (await db.select({ id: users.id, n: users.fullName }).from(users).where(inArray(users.id, ids))).map((u) => [u.id, u.n]) : []);
  return { adjustments: rows.map((r) => ({ ...r.a, title: r.title, originalTeacher: names.get(r.a.originalTeacherId ?? '') ?? null, substituteTeacher: names.get(r.a.substituteTeacherId ?? '') ?? null })) };
});
