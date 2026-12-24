import { db } from '../../shared/db';
import { classes, classEnrollments, attendanceRecords, users, batches, batchStudents, studentProfiles, timetables } from '../../shared/schema';
import { eq, and, inArray, desc, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { invalidateCachePattern } from '../../shared/redis';
import { admissionNumber } from './admission';

/** Batch roster plus anyone enrolled in just this class. Most students are only
 * in batchStudents, so reading classEnrollments alone gives an empty list. */
export async function classRoster(c: { id: string; batchId: string | null }) {
  const fields = { id: users.id, fullName: users.fullName, seq: studentProfiles.admissionSeq };
  const [batchRows, extraRows] = await Promise.all([
    c.batchId ? db.select(fields).from(batchStudents).innerJoin(users, eq(batchStudents.studentId, users.id))
      .leftJoin(studentProfiles, eq(studentProfiles.studentId, users.id)).where(eq(batchStudents.batchId, c.batchId)) : [],
    db.select(fields).from(classEnrollments).innerJoin(users, eq(classEnrollments.studentId, users.id))
      .leftJoin(studentProfiles, eq(studentProfiles.studentId, users.id)).where(eq(classEnrollments.classId, c.id)),
  ]);
  return [...new Map([...batchRows, ...extraRows].map((s) => [s.id, s])).values()];
}

/**
 * Roster for a single class - every enrolled student plus their current
 * attendance status (null if the teacher hasn't marked them yet). Scoped to
 * the class's own teacher or admin, same ownership check as the existing
 * class-participants endpoint in controllers.ts.
 */
export async function getClassRollCall({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const classRows = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRows.length === 0) {
      set.status = 404; return { success: false, error: 'Class not found.' };
    }
    const classInfo = classRows[0];
    if (!user.roles.includes('ADMIN') && classInfo.teacherId !== user.id) {
      set.status = 403; return { success: false, error: 'Forbidden: not your class.' };
    }

    const [roster, existing] = await Promise.all([
      classRoster(classInfo),
      db.select().from(attendanceRecords).where(eq(attendanceRecords.classId, params.classId)),
    ]);
    const statusByStudent = new Map(existing.map((r) => [r.studentId, r]));
    const students = roster.map((s) => ({
      id: s.id,
      fullName: s.fullName,
      admissionNumber: s.seq ? admissionNumber(s.seq) : null, // what the ID card QR holds
      status: statusByStudent.get(s.id)?.status ?? null,
      markedAt: statusByStudent.get(s.id)?.markedAt ?? null,
    }));

    return {
      success: true,
      class: { id: classInfo.id, title: classInfo.title, scheduledFor: classInfo.scheduledFor, status: classInfo.status },
      students,
    };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

/**
 * Bulk upsert - one call marks the whole roster for a class rather than
 * one request per student. `records: {studentId, status}[]`, status is one
 * of PRESENT/ABSENT/LATE/EXCUSED (attendanceStatusEnum).
 */
export async function markRollCall({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const classRows = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRows.length === 0) {
      set.status = 404; return { success: false, error: 'Class not found.' };
    }
    if (!user.roles.includes('ADMIN') && classRows[0].teacherId !== user.id) {
      set.status = 403; return { success: false, error: 'Forbidden: not your class.' };
    }

    const records: { studentId: string; status: string }[] = body.records || [];
    if (records.length === 0) {
      set.status = 400; return { success: false, error: 'records is required and must be non-empty.' };
    }
    const validStatuses = new Set(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']);
    for (const r of records) {
      if (!r.studentId || !validStatuses.has(r.status)) {
        set.status = 400; return { success: false, error: `Invalid record: ${JSON.stringify(r)}` };
      }
    }

    const enrolled = new Set((await classRoster(classRows[0])).map((s) => s.id));
    if (records.some((r) => !enrolled.has(r.studentId))) {
      set.status = 400; return { success: false, error: 'One of these students is not in this class. Refresh and try again.' };
    }

    for (const r of records) {
      await db.insert(attendanceRecords)
        .values({ classId: params.classId, studentId: r.studentId, status: r.status as any, markedBy: user.id })
        .onConflictDoUpdate({
          target: [attendanceRecords.classId, attendanceRecords.studentId],
          set: { status: r.status as any, markedBy: user.id, markedAt: new Date() },
        });
    }

    // Nobody "ends" a class held in a room, so taking attendance is what marks it
    // as held. Payroll and feedback only count COMPLETED classes.
    const held = classRows[0];
    if (held.mode === 'OFFLINE' && held.status === 'APPROVED' && held.scheduledFor.getTime() <= Date.now()) {
      await db.update(classes).set({ status: 'COMPLETED', endedAt: new Date(held.scheduledFor.getTime() + held.duration * 60_000) }).where(eq(classes.id, held.id));
      await db.update(timetables).set({ status: 'COMPLETED' }).where(eq(timetables.classId, held.id));
      await invalidateCachePattern('schedule:*');
    }

    return { success: true };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

/**
 * Admin oversight ledger - most recent classes that have at least one
 * attendance record, with a computed rate. Capped at 50 rows, most recent
 * first - a glance view, not a full report (Reports/Analytics owns the
 * cross-cutting numbers per CLAUDE.md's locked IA).
 */
export async function getAdminRollCallOverview({ headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    // selectDistinct + orderBy(markedAt) fails in Postgres ("ORDER BY expressions
    // must appear in select list") since markedAt isn't part of the distinct set -
    // group by classId and order by its most recent markedAt instead.
    const recentClassIds = await db
      .select({ classId: attendanceRecords.classId, lastMarkedAt: sql<Date>`max(${attendanceRecords.markedAt})` })
      .from(attendanceRecords)
      .groupBy(attendanceRecords.classId)
      .orderBy(desc(sql`max(${attendanceRecords.markedAt})`))
      .limit(50);
    const classIds = recentClassIds.map((r) => r.classId);
    if (classIds.length === 0) {
      return { success: true, sessions: [] };
    }

    const [classRows, allRecords] = await Promise.all([
      db.select({ id: classes.id, title: classes.title, scheduledFor: classes.scheduledFor, teacherName: classes.teacherName, batchId: classes.batchId })
        .from(classes)
        .where(inArray(classes.id, classIds)),
      db.select().from(attendanceRecords).where(inArray(attendanceRecords.classId, classIds)),
    ]);

    const batchIds = [...new Set(classRows.map((c) => c.batchId).filter(Boolean))] as string[];
    const batchRows = batchIds.length > 0
      ? await db.select({ id: batches.id, name: batches.name }).from(batches).where(inArray(batches.id, batchIds))
      : [];
    const batchNameById = new Map(batchRows.map((b) => [b.id, b.name]));

    const recordsByClass = new Map<string, typeof allRecords>();
    for (const r of allRecords) {
      if (!recordsByClass.has(r.classId)) recordsByClass.set(r.classId, []);
      recordsByClass.get(r.classId)!.push(r);
    }

    const sessions = classRows
      .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime())
      .map((c) => {
        const recs = recordsByClass.get(c.id) || [];
        const total = recs.length;
        const present = recs.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
        return {
          classId: c.id,
          title: c.title,
          scheduledFor: c.scheduledFor,
          teacherName: c.teacherName,
          batchName: c.batchId ? batchNameById.get(c.batchId) ?? null : null,
          total,
          present: recs.filter((r) => r.status === 'PRESENT').length,
          absent: recs.filter((r) => r.status === 'ABSENT').length,
          late: recs.filter((r) => r.status === 'LATE').length,
          excused: recs.filter((r) => r.status === 'EXCUSED').length,
          attendanceRate: total > 0 ? Math.round((present / total) * 100) : 0,
        };
      });

    return { success: true, sessions };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}
