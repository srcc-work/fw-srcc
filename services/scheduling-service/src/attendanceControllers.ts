import { db } from '../../shared/db';
import { classes, classEnrollments, attendanceRecords, users, batches, batchStudents } from '../../shared/schema';
import { eq, and, inArray, desc, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';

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

    // Most students are enrolled via their batch (batchStudents), not a
    // classEnrollments row - that table is only populated for standalone
    // (non-batch) classes or the join-time auto-enroll fallback. Querying
    // classEnrollments alone left roll-call empty for virtually every
    // batch-enrolled class - same bug already fixed for the classroom
    // join-room/participants endpoints in controllers.ts, ported here.
    const [batchRoster, standaloneRoster, existing] = await Promise.all([
      classInfo.batchId
        ? db.select({ id: users.id, fullName: users.fullName })
            .from(batchStudents)
            .innerJoin(users, eq(batchStudents.studentId, users.id))
            .where(eq(batchStudents.batchId, classInfo.batchId))
        : Promise.resolve([]),
      db.select({ id: users.id, fullName: users.fullName })
        .from(classEnrollments)
        .innerJoin(users, eq(classEnrollments.studentId, users.id))
        .where(eq(classEnrollments.classId, params.classId)),
      db.select().from(attendanceRecords).where(eq(attendanceRecords.classId, params.classId)),
    ]);

    const rosterById = new Map<string, { id: string; fullName: string }>();
    for (const s of batchRoster) rosterById.set(s.id, s);
    for (const s of standaloneRoster) rosterById.set(s.id, s);

    const statusByStudent = new Map(existing.map((r) => [r.studentId, r]));
    const students = [...rosterById.values()].map((s) => ({
      id: s.id,
      fullName: s.fullName,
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

    for (const r of records) {
      await db.insert(attendanceRecords)
        .values({ classId: params.classId, studentId: r.studentId, status: r.status as any, markedBy: user.id })
        .onConflictDoUpdate({
          target: [attendanceRecords.classId, attendanceRecords.studentId],
          set: { status: r.status as any, markedBy: user.id, markedAt: new Date() },
        });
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
