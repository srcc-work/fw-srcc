import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../shared/db';
import { createBulkNotifications, createNotification } from '../../shared/notificationHelper';
import { admins, calendarEvents, classes, notices, officeTasks, students, teachers, users } from '../../shared/schema';
import type { AuthUser } from '../../shared/authMiddleware';
import { addDays, dateRange, daysBetween, HttpError, istInstant, oneOf, optionalDate, paging, requiredText, route, searchPattern, text, todayIST } from './http';

const AUDIENCES = ['ALL', 'TEACHERS', 'STUDENTS'] as const;
type Audience = (typeof AUDIENCES)[number];
const isAdmin = (user: AuthUser) => user.roles.includes('ADMIN');
/** What this person may read. The office sees everything it has published. */
const audiencesFor = (user: AuthUser): Audience[] => isAdmin(user) ? [...AUDIENCES]
  : ['ALL', ...(user.roles.includes('TEACHER') ? ['TEACHERS' as const] : []), ...(user.roles.includes('STUDENT') ? ['STUDENTS' as const] : [])];

async function peopleIn(audience: Audience): Promise<string[]> {
  const active = (table: typeof teachers | typeof students) =>
    db.select({ id: users.id }).from(table as typeof teachers).innerJoin(users, eq(users.id, (table as typeof teachers).id)).where(and(isNull(users.deletedAt), eq(users.isBanned, false)));
  const rows = await Promise.all([audience !== 'STUDENTS' ? active(teachers) : [], audience !== 'TEACHERS' ? active(students) : []]);
  return [...new Set(rows.flat().map((r) => r.id))];
}

// --- Notice board ----------------------------------------------------------------------
export const listNotices = route(['ADMIN', 'TEACHER', 'STUDENT'], async ({ user, query }) => {
  const { limit, offset } = paging(query, 10);
  const like = searchPattern(query.q), today = todayIST();
  const current = or(isNull(notices.expiresOn), gte(notices.expiresOn, today));
  const where = and(inArray(notices.audience, audiencesFor(user)),
    isAdmin(user) ? (query.show === 'ENDED' ? lt(notices.expiresOn, today) : query.show === 'CURRENT' ? current : undefined) : current,
    like ? or(ilike(notices.title, like), ilike(notices.body, like)) : undefined);
  const [rows, [{ n }]] = await Promise.all([
    db.select({ id: notices.id, title: notices.title, body: notices.body, audience: notices.audience, pinned: notices.pinned, expiresOn: notices.expiresOn, createdAt: notices.createdAt, authorName: users.fullName })
      .from(notices).leftJoin(users, eq(users.id, notices.createdBy)).where(where).orderBy(desc(notices.pinned), desc(notices.createdAt), asc(notices.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(notices).where(where),
  ]);
  return { notices: rows, total: Number(n) };
});

const noticeFields = (body: any) => ({
  title: requiredText(body.title, 'Title', 120), body: requiredText(body.body, 'Notice', 3000), audience: oneOf(body.audience, AUDIENCES, 'Who sees it'),
  pinned: body.pinned === true, expiresOn: optionalDate(body.expiresOn, 'Last day'),
});
export const createNotice = route(['ADMIN'], async ({ body, user }) => {
  const values = noticeFields(body);
  if (values.expiresOn && values.expiresOn < todayIST()) throw new HttpError(400, 'The last day cannot be in the past.');
  const [notice] = await db.insert(notices).values({ ...values, createdBy: user.id }).returning();
  const people = body.notify === false ? [] : await peopleIn(values.audience);
  await createBulkNotifications(people, { category: 'BROADCAST', type: 'NOTICE', title: values.title, message: values.body.length > 160 ? `${values.body.slice(0, 157)}...` : values.body, metadata: { url: '/notices' } });
  return { notice, notified: people.length };
});
export const updateNotice = route(['ADMIN'], async ({ params, body }) => {
  const [notice] = await db.update(notices).set(noticeFields(body)).where(eq(notices.id, params.id)).returning();
  if (!notice) throw new HttpError(404, 'Notice not found.');
  return { notice };
});
export const deleteNotice = route(['ADMIN'], async ({ params }) => {
  if (!(await db.delete(notices).where(eq(notices.id, params.id)).returning({ id: notices.id })).length) throw new HttpError(404, 'Notice not found.');
  return {};
});

// --- Holidays and events ---------------------------------------------------------------
const EVENT_KINDS = ['HOLIDAY', 'EVENT', 'EXAM', 'MEETING'] as const;

export const listCalendarEvents = route(['ADMIN', 'TEACHER', 'STUDENT'], async ({ user, query }) => {
  const { limit, offset } = paging(query, 100);
  const like = searchPattern(query.q);
  const from = optionalDate(query.from, 'From'), to = optionalDate(query.to, 'To');
  const where = and(inArray(calendarEvents.audience, audiencesFor(user)),
    from ? gte(calendarEvents.endDate, from) : undefined, to ? lte(calendarEvents.startDate, to) : undefined,
    query.kind ? eq(calendarEvents.kind, oneOf(query.kind, EVENT_KINDS, 'Type')) : undefined,
    like ? ilike(calendarEvents.title, like) : undefined);
  const [rows, [{ n }]] = await Promise.all([
    db.select({ id: calendarEvents.id, title: calendarEvents.title, kind: calendarEvents.kind, startDate: calendarEvents.startDate, endDate: calendarEvents.endDate, audience: calendarEvents.audience, details: calendarEvents.details })
      .from(calendarEvents).where(where).orderBy(query.past === '1' ? desc(calendarEvents.startDate) : asc(calendarEvents.startDate), asc(calendarEvents.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(calendarEvents).where(where),
  ]);
  return { events: rows, total: Number(n) };
});

function eventFields(body: any) {
  const range = dateRange({ startDate: body.startDate, endDate: body.endDate || body.startDate });
  if (daysBetween(range.startDate, range.endDate) > 120) throw new HttpError(400, 'An entry can last up to 120 days.');
  return { ...range, title: requiredText(body.title, 'Title', 120), kind: oneOf(body.kind, EVENT_KINDS, 'Type'), audience: oneOf(body.audience, AUDIENCES, 'Who sees it'), details: text(body.details, 'Details', { max: 1000 }) };
}
/** A holiday never moves classes by itself: the office is told how many are still on the timetable. */
async function classesDuring(e: { kind: string; startDate: string; endDate: string }) {
  if (e.kind !== 'HOLIDAY') return 0;
  const [{ n }] = await db.select({ n: count() }).from(classes).where(and(gte(classes.scheduledFor, istInstant(e.startDate)), lt(classes.scheduledFor, istInstant(addDays(e.endDate, 1))), ne(classes.status, 'COMPLETED')));
  return Number(n);
}
export const createCalendarEvent = route(['ADMIN'], async ({ body, user }) => {
  const values = eventFields(body);
  const [event] = await db.insert(calendarEvents).values({ ...values, createdBy: user.id }).returning();
  return { event, classesStillOn: await classesDuring(values) };
});
export const updateCalendarEvent = route(['ADMIN'], async ({ params, body }) => {
  const values = eventFields(body);
  const [event] = await db.update(calendarEvents).set(values).where(eq(calendarEvents.id, params.id)).returning();
  if (!event) throw new HttpError(404, 'Entry not found.');
  return { event, classesStillOn: await classesDuring(values) };
});
export const deleteCalendarEvent = route(['ADMIN'], async ({ params }) => {
  if (!(await db.delete(calendarEvents).where(eq(calendarEvents.id, params.id)).returning({ id: calendarEvents.id })).length) throw new HttpError(404, 'Entry not found.');
  return {};
});

// --- Tasks (office and teachers) ---------------------------------------------------------
const TASK_STATUSES = ['TODO', 'DOING', 'DONE'] as const, PRIORITIES = ['HIGH', 'NORMAL', 'LOW'] as const;
const author = alias(users, 'task_author');
const visibleTasks = (user: AuthUser) => isAdmin(user) ? undefined : or(eq(officeTasks.assigneeId, user.id), eq(officeTasks.createdBy, user.id));

export const listTasks = route(['ADMIN', 'TEACHER'], async ({ user, query }) => {
  const { limit, offset } = paging(query);
  const like = searchPattern(query.q), today = todayIST();
  const base = and(visibleTasks(user), query.mine === '1' ? eq(officeTasks.assigneeId, user.id) : undefined, like ? or(ilike(officeTasks.title, like), ilike(officeTasks.details, like)) : undefined);
  const where = and(base, query.status ? eq(officeTasks.status, oneOf(query.status, TASK_STATUSES, 'Status')) : undefined);
  const [rows, [{ n }], byStatus, [{ late }], people] = await Promise.all([
    db.select({
      id: officeTasks.id, title: officeTasks.title, details: officeTasks.details, status: officeTasks.status, priority: officeTasks.priority, dueOn: officeTasks.dueOn,
      assigneeId: officeTasks.assigneeId, assigneeName: users.fullName, createdBy: officeTasks.createdBy, createdByName: author.fullName, completedAt: officeTasks.completedAt,
    }).from(officeTasks).innerJoin(users, eq(users.id, officeTasks.assigneeId)).leftJoin(author, eq(author.id, officeTasks.createdBy)).where(where)
      .orderBy(sql`(${officeTasks.status} = 'DONE')`, sql`${officeTasks.dueOn} asc nulls last`, sql`case ${officeTasks.priority} when 'HIGH' then 0 when 'NORMAL' then 1 else 2 end`, desc(officeTasks.createdAt), asc(officeTasks.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(officeTasks).where(where),
    db.select({ status: officeTasks.status, n: count() }).from(officeTasks).where(base).groupBy(officeTasks.status),
    db.select({ late: count() }).from(officeTasks).where(and(base, ne(officeTasks.status, 'DONE'), lt(officeTasks.dueOn, today))),
    isAdmin(user) ? Promise.all([
      db.select({ id: users.id, name: users.fullName }).from(admins).innerJoin(users, eq(users.id, admins.id)).where(isNull(users.deletedAt)),
      db.select({ id: users.id, name: users.fullName }).from(teachers).innerJoin(users, eq(users.id, teachers.id)).where(isNull(users.deletedAt)),
    ]).then(([a, t]) => [...new Map([...a.map((p) => ({ ...p, role: 'Office' })), ...t.map((p) => ({ ...p, role: 'Teacher' }))].map((p) => [p.id, p])).values()].sort((x, y) => x.name.localeCompare(y.name))) : [],
  ]);
  return {
    tasks: rows.map((t) => ({ ...t, canEdit: isAdmin(user) || t.createdBy === user.id })), total: Number(n), late: Number(late), people,
    statusCounts: Object.fromEntries(byStatus.map((s) => [s.status, Number(s.n)])),
  };
});

async function taskFields(body: any, user: AuthUser) {
  const assigneeId = isAdmin(user) ? requiredText(body.assigneeId, 'Who does it') : user.id; // a teacher's own list
  if (assigneeId !== user.id) {
    const found = await Promise.all([db.select({ id: admins.id }).from(admins).where(eq(admins.id, assigneeId)), db.select({ id: teachers.id }).from(teachers).where(eq(teachers.id, assigneeId))]);
    if (!found.flat().length) throw new HttpError(400, 'Choose a person from the list.');
  }
  return { title: requiredText(body.title, 'Task', 160), details: text(body.details, 'Details', { max: 1500 }), priority: oneOf(body.priority || 'NORMAL', PRIORITIES, 'Priority'), dueOn: optionalDate(body.dueOn, 'Due date'), assigneeId };
}
const tellAssignee = (task: typeof officeTasks.$inferSelect, by: AuthUser) => task.assigneeId === by.id ? undefined
  : createNotification({ userId: task.assigneeId, category: 'SYSTEM', type: 'TASK_ASSIGNED', title: 'A task for you', message: task.title, metadata: { url: '/tasks' } });

export const createTask = route(['ADMIN', 'TEACHER'], async ({ body, user }) => {
  const [task] = await db.insert(officeTasks).values({ ...(await taskFields(body, user)), createdBy: user.id }).returning();
  await tellAssignee(task, user);
  return { task };
});
export const updateTask = route(['ADMIN', 'TEACHER'], async ({ params, body, user }) => {
  const [old] = await db.select().from(officeTasks).where(and(eq(officeTasks.id, params.id), visibleTasks(user)));
  if (!old) throw new HttpError(404, 'Task not found.');
  if (!isAdmin(user) && old.createdBy !== user.id) throw new HttpError(403, 'Only the person who set this task can change it. You can still mark it as done.');
  const [task] = await db.update(officeTasks).set(await taskFields(body, user)).where(eq(officeTasks.id, params.id)).returning();
  if (task.assigneeId !== old.assigneeId) await tellAssignee(task, user);
  return { task };
});
export const setTaskStatus = route(['ADMIN', 'TEACHER'], async ({ params, body, user }) => {
  const status = oneOf(body.status, TASK_STATUSES, 'Status');
  const [task] = await db.update(officeTasks).set({ status, completedAt: status === 'DONE' ? new Date() : null }).where(and(eq(officeTasks.id, params.id), visibleTasks(user))).returning();
  if (!task) throw new HttpError(404, 'Task not found.');
  if (status === 'DONE' && task.createdBy && task.createdBy !== user.id) {
    await createNotification({ userId: task.createdBy, category: 'SYSTEM', type: 'TASK_DONE', title: 'Task finished', message: task.title, metadata: { url: '/tasks' } });
  }
  return { task };
});
export const deleteTask = route(['ADMIN', 'TEACHER'], async ({ params, user }) => {
  const gone = await db.delete(officeTasks).where(and(eq(officeTasks.id, params.id), isAdmin(user) ? undefined : eq(officeTasks.createdBy, user.id))).returning({ id: officeTasks.id });
  if (!gone.length) throw new HttpError(404, 'Task not found, or it was set by someone else.');
  return {};
});
