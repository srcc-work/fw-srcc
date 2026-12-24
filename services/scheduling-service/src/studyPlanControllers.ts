import { and, asc, count, eq, gte, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { db } from '../../shared/db';
import { studyTasks } from '../../shared/schema';
import { addDays, HttpError, isoDate, oneOf, paging, requiredText, route, text, todayIST } from './http';

const minutes = (value: unknown, label: string, min: number, max: number) => {
  const n = value === '' || value == null ? NaN : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${label} must be from ${min} to ${max} minutes.`);
  return n;
};
const mine = (user: { id: string }, id: string) => and(eq(studyTasks.id, id), eq(studyTasks.studentId, user.id));

export const listStudyTasks = route(['STUDENT'], async ({ user, query }) => {
  const { limit, offset } = paging(query, 20);
  const today = todayIST(), weekStart = addDays(today, -6);
  const show = oneOf(query.show || 'TODAY', ['TODAY', 'UPCOMING', 'DONE'] as const, 'Show');
  const own = eq(studyTasks.studentId, user.id);
  const views = {
    TODAY: and(own, isNull(studyTasks.doneAt), lt(studyTasks.studyOn, addDays(today, 1))), // includes what was left from earlier days
    UPCOMING: and(own, isNull(studyTasks.doneAt), gte(studyTasks.studyOn, addDays(today, 1))),
    DONE: and(own, isNotNull(studyTasks.doneAt)),
  };
  const [tasks, counts, days] = await Promise.all([
    db.select({ id: studyTasks.id, title: studyTasks.title, subject: studyTasks.subject, studyOn: studyTasks.studyOn, targetMinutes: studyTasks.targetMinutes, spentMinutes: studyTasks.spentMinutes, doneAt: studyTasks.doneAt }).from(studyTasks).where(views[show])
      .orderBy(show === 'DONE' ? sql`${studyTasks.doneAt} desc` : asc(studyTasks.studyOn), asc(studyTasks.createdAt), asc(studyTasks.id)).limit(limit).offset(offset),
    Promise.all(Object.entries(views).map(async ([k, w]) => [k, Number((await db.select({ n: count() }).from(studyTasks).where(w))[0].n)] as const)),
    db.select({ day: studyTasks.studyOn, minutes: sql<number>`sum(${studyTasks.spentMinutes})::int` }).from(studyTasks).where(and(own, gte(studyTasks.studyOn, weekStart), lt(studyTasks.studyOn, addDays(today, 1)))).groupBy(studyTasks.studyOn),
  ]);
  const byShow = Object.fromEntries(counts);
  return { tasks, total: byShow[show], counts: byShow, week: Array.from({ length: 7 }, (_, i) => { const day = addDays(weekStart, i); return { day, minutes: days.find((d) => d.day === day)?.minutes ?? 0 }; }) };
});

const fields = (body: any) => ({ title: requiredText(body.title, 'What to study', 160), subject: text(body.subject, 'Subject', { max: 80 }), studyOn: isoDate(body.studyOn, 'Day'), targetMinutes: minutes(body.targetMinutes, 'Time', 5, 600) });
export const createStudyTask = route(['STUDENT'], async ({ user, body }) => {
  const values = fields(body);
  if (values.studyOn < todayIST()) throw new HttpError(400, 'Choose today or a later day.');
  if (Number((await db.select({ n: count() }).from(studyTasks).where(and(eq(studyTasks.studentId, user.id), isNull(studyTasks.doneAt))))[0].n) >= 300) throw new HttpError(409, 'Your list is very long. Finish or delete some entries first.');
  const [task] = await db.insert(studyTasks).values({ ...values, studentId: user.id }).returning({ id: studyTasks.id });
  return { task };
});
export const updateStudyTask = route(['STUDENT'], async ({ user, params, body }) => {
  if (!(await db.update(studyTasks).set(fields(body)).where(mine(user, params.id)).returning({ id: studyTasks.id })).length) throw new HttpError(404, 'This is not on your list any more.');
  return {};
});
/** Adds the minutes of a finished timer. The time counts for the day it was studied. */
export const logStudyTime = route(['STUDENT'], async ({ user, params, body }) => {
  const add = minutes(body.minutes, 'Time studied', 1, 240);
  const [task] = await db.update(studyTasks).set({ spentMinutes: sql`least(${studyTasks.spentMinutes} + ${add}, 1440)`, studyOn: sql`greatest(${studyTasks.studyOn}, ${todayIST()}::date)` }).where(mine(user, params.id)).returning({ spentMinutes: studyTasks.spentMinutes });
  if (!task) throw new HttpError(404, 'This is not on your list any more.');
  return { task };
});
export const markStudyTask = route(['STUDENT'], async ({ user, params, body }) => {
  if (!(await db.update(studyTasks).set({ doneAt: body.done === true ? new Date() : null }).where(mine(user, params.id)).returning({ id: studyTasks.id })).length) throw new HttpError(404, 'This is not on your list any more.');
  return {};
});
export const deleteStudyTask = route(['STUDENT'], async ({ user, params }) => {
  if (!(await db.delete(studyTasks).where(mine(user, params.id)).returning({ id: studyTasks.id })).length) throw new HttpError(404, 'This is not on your list any more.');
  return {};
});
