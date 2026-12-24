import { and, asc, eq, gte, isNull, or } from 'drizzle-orm';
import { db } from '../../shared/db';
import { invalidateCachePattern } from '../../shared/redis';
import { createBulkNotifications } from '../../shared/notificationHelper';
import { batchStudents, batches, rooms, teachers, users } from '../../shared/schema';
import { HttpError, hhmm, isoDate, istInstant, oneOf, requiredText, route, todayIST } from './http';
import { regenerateBatchSchedule } from './preferenceControllers';
import { DAYS, findClashes, overlaps, solveTimetable, type Busy, type Lesson, type Period } from './timetableSolver';

type Batch = typeof batches.$inferSelect;
const MODES = ['ONLINE', 'OFFLINE'] as const;

async function load() {
  const [rows, roster, roomRows] = await Promise.all([
    db.select().from(batches).where(and(eq(batches.isDeleted, false), or(isNull(batches.endDate), gte(batches.endDate, istInstant(todayIST()))))).orderBy(asc(batches.name)),
    db.select().from(batchStudents), db.select().from(rooms).orderBy(asc(rooms.name)),
  ]);
  const studentsOf = new Map<string, string[]>();
  for (const r of roster) studentsOf.set(r.batchId, [...(studentsOf.get(r.batchId) ?? []), r.studentId]);
  return { rows, studentsOf, roomRows };
}

function slotsOf(b: Batch) {
  let week: Record<string, any> = {};
  try { week = JSON.parse(b.availability || '{}'); } catch { /* treated as empty */ }
  return DAYS.flatMap((day) => (week[day]?.enabled ? (week[day].slots ?? (week[day].from ? [week[day]] : [])) : []).filter((s: any) => s?.from && s?.to)
    .map((s: any) => ({ day, from: s.from as string, to: s.to as string, subject: (s.subject ?? b.subject) as string, teacherId: (s.teacherId ?? b.teacherId) as string, mode: s.mode === 'OFFLINE' ? 'OFFLINE' as const : 'ONLINE' as const, room: (s.room ?? null) as string | null })));
}
const busyFrom = (list: Batch[], studentsOf: Map<string, string[]>): Busy[] => list.flatMap((b) => slotsOf(b).map((s) => ({ ...s, students: studentsOf.get(b.id) ?? [], label: b.name })));

export const getGeneratorData = route(['ADMIN'], async () => {
  const { rows, studentsOf, roomRows } = await load();
  const people = await db.select({ id: users.id, name: users.fullName }).from(teachers).innerJoin(users, eq(teachers.id, users.id)).where(isNull(users.deletedAt)).orderBy(asc(users.fullName));
  return {
    rooms: roomRows, teachers: people,
    batches: rows.map((b) => {
      const slots = slotsOf(b), groups = new Map<string, { subject: string; teacherId: string; mode: string; perWeek: number }>();
      for (const s of slots) { const k = `${s.subject}|${s.teacherId}`, g = groups.get(k); if (g) g.perWeek++; else groups.set(k, { subject: s.subject, teacherId: s.teacherId, mode: s.mode, perWeek: 1 }); }
      return { id: b.id, name: b.name, students: studentsOf.get(b.id)?.length ?? 0, lessons: groups.size ? [...groups.values()] : [{ subject: b.subject, teacherId: b.teacherId, mode: 'ONLINE', perWeek: 3 }] };
    }),
  };
});

function period(p: any): Period {
  const out = { from: hhmm(p?.from, 'Start time'), to: hhmm(p?.to, 'End time') };
  if (out.to <= out.from) throw new HttpError(400, 'Each class time must end after it starts.');
  return out;
}

export const previewTimetable = route(['ADMIN'], async ({ body }) => {
  const days = DAYS.filter((d) => Array.isArray(body.days) && body.days.includes(d));
  const periods: Period[] = (Array.isArray(body.periods) ? body.periods : []).map(period);
  if (days.length === 0 || periods.length === 0 || periods.length > 16) throw new HttpError(400, 'Choose at least one day and between 1 and 16 class times.');
  if (periods.some((a, i) => periods.some((b, j) => j > i && overlaps(a, b)))) throw new HttpError(400, 'Class times cannot overlap.');
  const { rows, studentsOf, roomRows } = await load(), byId = new Map(rows.map((b) => [b.id, b]));
  const staff = new Set((await db.select({ id: teachers.id }).from(teachers)).map((t) => t.id));
  const lessons: Lesson[] = (Array.isArray(body.lessons) ? body.lessons : []).map((l: any) => {
    const b = byId.get(l.batchId);
    if (!b) throw new HttpError(404, 'One of the batches no longer exists.');
    if (!staff.has(l.teacherId)) throw new HttpError(400, `Choose a teacher for ${b.name}.`);
    return { batchId: b.id, subject: requiredText(l.subject, 'Subject', 100), teacherId: l.teacherId, students: studentsOf.get(b.id) ?? [], mode: oneOf(l.mode, MODES, 'Mode'), perWeek: classesPerWeek(l.perWeek) };
  });
  if (lessons.length === 0 || lessons.length > 120) throw new HttpError(400, 'Choose between 1 and 120 subjects to place.');
  const chosen = new Set(lessons.map((l) => l.batchId));
  const result = solveTimetable({ lessons, days, periods, rooms: roomRows, busy: busyFrom(rows.filter((b) => !chosen.has(b.id)), studentsOf), maxPerTeacherDay: Math.min(12, Math.max(1, Number(body.maxPerTeacherDay) || 6)) });
  return result;
});
const classesPerWeek = (v: unknown) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 14) throw new HttpError(400, 'Classes a week must be between 1 and 14.'); return n; };

/** Saves a previewed timetable. Clashes are checked again: something may have changed since. */
export const applyTimetable = route(['ADMIN'], async ({ body }) => {
  const startDate = isoDate(body.startDate, 'Start date');
  if (startDate <= todayIST()) throw new HttpError(400, 'A new timetable can start from tomorrow at the earliest.');
  const { rows, studentsOf, roomRows } = await load(), byId = new Map(rows.map((b) => [b.id, b])), roomOf = new Map(roomRows.map((r) => [r.name, r]));
  const staff = new Set((await db.select({ id: teachers.id }).from(teachers)).map((t) => t.id));
  const entries = (Array.isArray(body.entries) ? body.entries : []).map((e: any) => {
    const b = byId.get(e.batchId), mode = oneOf(e.mode, MODES, 'Mode'), room = mode === 'OFFLINE' ? requiredText(e.room, 'Room', 80) : null, students = studentsOf.get(e.batchId) ?? [];
    if (!b || !staff.has(e.teacherId)) throw new HttpError(409, 'A batch or teacher has changed. Generate the timetable again.');
    if (room && (roomOf.get(room)?.capacity ?? 0) < students.length) throw new HttpError(409, `${room} is too small for ${b.name}, or no longer exists.`);
    return { batchId: b.id, day: oneOf(e.day, DAYS, 'Day'), ...period(e), subject: requiredText(e.subject, 'Subject', 100), teacherId: e.teacherId as string, mode, room, students, label: b.name };
  });
  if (entries.length === 0) throw new HttpError(400, 'There is nothing to save.');
  const chosen = new Set<string>(entries.map((e: any) => e.batchId));
  const clashes = findClashes(entries, busyFrom(rows.filter((b) => !chosen.has(b.id)), studentsOf));
  if (clashes.length) throw new HttpError(409, `This timetable now has a clash: ${clashes[0]} Generate it again.`);
  const from = istInstant(startDate);
  for (const id of chosen) {
    const b = byId.get(id)!, week: Record<string, any> = {};
    for (const e of entries.filter((x: any) => x.batchId === id)) (week[e.day] ??= { enabled: true, slots: [] }).slots.push({ from: e.from, to: e.to, subject: e.subject, teacherId: e.teacherId, mode: e.mode, ...(e.room ? { room: e.room } : {}) });
    const [updated] = await db.update(batches).set({ availability: JSON.stringify(week), updatedAt: new Date() }).where(eq(batches.id, b.id)).returning();
    await regenerateBatchSchedule(updated, week, from, from);
  }
  await invalidateCachePattern('schedule:*');
  const told = [...new Set<string>(entries.flatMap((e: any) => [e.teacherId, ...e.students]))];
  await createBulkNotifications(told, { category: 'SCHEDULE', type: 'TIMETABLE_UPDATED', title: 'New timetable', message: `Your class timetable changes from ${new Date(`${startDate}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long' })}. Please check your new timings.` });
  return { batches: chosen.size, notified: told.length };
});

export const saveRoom = route(['ADMIN'], async ({ params, body }) => {
  const values = { name: requiredText(body.name, 'Room name', 80), capacity: seatCount(body.capacity) };
  const [room] = params.id ? await db.update(rooms).set(values).where(eq(rooms.id, params.id)).returning() : await db.insert(rooms).values(values).returning();
  if (!room) throw new HttpError(404, 'Room not found.');
  return { room };
});
const seatCount = (v: unknown) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 1000) throw new HttpError(400, 'Seats must be between 1 and 1,000.'); return n; };
export const deleteRoom = route(['ADMIN'], async ({ params }) => { await db.delete(rooms).where(eq(rooms.id, params.id)); return {}; });
