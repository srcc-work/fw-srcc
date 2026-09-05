import { AccessToken } from 'livekit-server-sdk';
import { db } from '../../shared/db';
import { enforceSingleActiveClass } from '../../shared/roomSessionGuard';
import {
  users, students, parentStudentLink, batches, batchStudents, classes, timetables,
  classEnrollments, classParticipantSessions,
} from '../../shared/schema';
import { eq, and, inArray, desc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { applyClassesPagination } from './controllers';

// Same thresholds as the student/teacher self-attendance endpoints
// (scheduling-service/src/controllers.ts) — kept as its own copy here
// rather than exported/shared, matching that file's own precedent of the
// teacher variant duplicating the student variant's identical function.
function classifyAttendance(percentage: number): 'PRESENT' | 'PARTIAL' | 'ABSENT' {
  if (percentage > 80) return 'PRESENT';
  if (percentage >= 40) return 'PARTIAL';
  return 'ABSENT';
}

const livekitApiKey = process.env.LIVEKIT_API_KEY!;
const livekitApiSecret = process.env.LIVEKIT_API_SECRET!;
const livekitUrl = process.env.LIVEKIT_URL!;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toDateStr(val: any): string {
  if (!val) return '';
  const d = val instanceof Date ? val : (typeof val === 'string' ? new Date(val) : null);
  if (!d || isNaN(d.getTime())) return '';
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().substring(0, 10);
}

// The one check every parent-facing endpoint in this file relies on. A parent's
// JWT only ever proves activeRole === 'PARENT' — it carries no notion of WHICH
// child a request is for, so every route re-verifies the (parentId, childId) pair
// against parentStudentLink itself before touching any of that child's data. This
// is what makes "no other parent can access these details by changing a few
// things" actually true, rather than relying on the frontend not sending a
// different childId.
async function assertParentOfChild(parentId: string, childId: string): Promise<void> {
  const row = await db.select().from(parentStudentLink)
    .where(and(eq(parentStudentLink.parentId, parentId), eq(parentStudentLink.studentId, childId)))
    .limit(1);
  if (row.length === 0) {
    throw new Error('Forbidden: not linked to this child.');
  }
}

async function requireParent(headers: any) {
  const user = await verifyToken(headers['authorization']);
  if (!user.roles.includes('PARENT')) {
    const err: any = new Error('Forbidden: Parents only.');
    err.status = 403;
    throw err;
  }
  return user;
}

export async function getParentChildren({ headers, set }: any) {
  try {
    const user = await requireParent(headers);

    const links = await db.select({ studentId: parentStudentLink.studentId, relationship: parentStudentLink.relationship })
      .from(parentStudentLink).where(eq(parentStudentLink.parentId, user.id));

    if (links.length === 0) return { success: true, children: [] };

    const childIds = links.map((l) => l.studentId);
    const childUsers = await db.select({ id: users.id, fullName: users.fullName }).from(users).where(inArray(users.id, childIds));
    const childRows = await db.select({ id: students.id, location: students.location }).from(students).where(inArray(students.id, childIds));
    const locationById = new Map(childRows.map((r) => [r.id, r.location]));
    const relationshipById = new Map(links.map((l) => [l.studentId, l.relationship]));

    const children = childUsers.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      location: locationById.get(u.id) || null,
      relationship: relationshipById.get(u.id) || null,
    }));

    return { success: true, children };
  } catch (err: any) {
    console.error('getParentChildren Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = err.status || 403; return { success: false, error: err.message }; }
    set.status = err.status || 500; return { success: false, error: err.message };
  }
}

// Same query shape as getClasses/getStudentClasses (controllers.ts) — timetables
// joined to batches/classes — just scoped to an explicit childId instead of the
// requesting user's own id, and guarded by assertParentOfChild first.
export async function getParentChildSchedule({ params, headers, query, set }: any) {
  try {
    const user = await requireParent(headers);
    const { childId } = params;
    await assertParentOfChild(user.id, childId);

    const enrolledBatchIds = (await db.select({ batchId: batchStudents.batchId })
      .from(batchStudents).where(eq(batchStudents.studentId, childId))).map((r) => r.batchId);

    if (enrolledBatchIds.length === 0) return { success: true, classes: [] };

    const result = await db.select({
      classId: classes.id,
      batchId: batches.id,
      title: batches.name,
      subject: batches.subject,
      scheduledFor: timetables.scheduledDate,
      startTime: timetables.startTime,
      endTime: timetables.endTime,
      allocatedDuration: timetables.allocatedDurationMinutes,
      status: timetables.status,
      teacherName: classes.teacherName,
      agenda: timetables.agenda,
      timetableId: timetables.id,
      recordingUrl: classes.recordingUrl,
      recordingStartedAt: classes.recordingStartedAt,
      endedAt: classes.endedAt,
      parentsCanJoin: batches.parentsCanJoin,
    })
      .from(timetables)
      .innerJoin(batches, eq(timetables.batchId, batches.id))
      .leftJoin(classes, eq(timetables.classId, classes.id))
      .where(and(inArray(batches.id, enrolledBatchIds), eq(batches.isDeleted, false)))
      .orderBy(timetables.scheduledDate, timetables.startTime);

    const counters: Record<string, number> = {};
    const childClasses = result.map((r) => {
      counters[r.batchId] = (counters[r.batchId] || 0) + 1;
      return {
        id: r.classId || r.timetableId,
        classId: r.classId,
        timetableId: r.timetableId,
        batchId: r.batchId,
        title: `${r.title} - Class ${counters[r.batchId]}`,
        subject: r.subject,
        teacherName: r.teacherName,
        scheduledDate: toDateStr(r.scheduledFor),
        startTime: r.startTime,
        endTime: r.endTime,
        scheduledFor: r.scheduledFor && r.startTime ? `${toDateStr(r.scheduledFor)}T${String(r.startTime).substring(0, 5)}:00` : toDateStr(r.scheduledFor),
        duration: r.allocatedDuration,
        status: r.status,
        agenda: r.agenda,
        recordingUrl: r.recordingUrl,
        recordingStartedAt: r.recordingStartedAt,
        endedAt: r.endedAt,
        parentsCanJoin: r.parentsCanJoin,
      };
    });
    childClasses.sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());

    // No-op unless `page`/`recordedOnly` is present (getParentChildDashboard's
    // internal call never sends `query`, so its full-schedule tiles are
    // unaffected) — same additive pagination shape as the student/teacher
    // classes endpoints. Backs the parent app's own paginated Recordings list.
    return applyClassesPagination({ success: true, classes: childClasses }, query);
  } catch (err: any) {
    console.error('getParentChildSchedule Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = err.status || 403; return { success: false, error: err.message }; }
    set.status = err.status || 500; return { success: false, error: err.message };
  }
}

// Composes just the class-schedule-derived tiles (next/current session, upcoming
// list, recent completed sessions, simple session-count stat). Score/attendance-%
// analytics already exist and are fetched separately by the frontend from
// exam-service's GET /parent/progress/:studentId (getParentProgress,
// services/exam-service/src/controllers.ts) — no need to duplicate that here.
export async function getParentChildDashboard({ params, headers, set }: any) {
  try {
    const user = await requireParent(headers);
    const { childId } = params;
    await assertParentOfChild(user.id, childId);

    const scheduleResult = await getParentChildSchedule({ params: { childId }, headers, set: {} });
    if (!scheduleResult.success) return scheduleResult;

    const now = Date.now();
    // `applyClassesPagination`'s return type (now used by getParentChildSchedule)
    // widens `success` to `boolean` across its branches, which breaks the usual
    // `if (!x.success) return x` narrowing above — cast past it rather than
    // fight the inference (this call site never passes `query`, so it always
    // gets the plain unpaginated `{success:true, classes}` shape back).
    const allClasses = (scheduleResult as { classes: any[] }).classes;
    // A class can get stuck at ACTIVE forever if the room_finished webhook never
    // fires (crashed browser, dropped connection, etc.) — don't trust the status
    // column alone. Mirrors the client-side getClassStatus "4 hours past scheduled
    // end -> expired" grace period (modules/parent/components.tsx) so a stale row
    // doesn't show as "Live now" indefinitely.
    const current = allClasses.find((c) => {
      if (c.status !== 'ONGOING' && c.status !== 'ACTIVE') return false;
      const scheduledEnd = new Date(c.scheduledFor).getTime() + (Number(c.duration) || 60) * 60000;
      return now <= scheduledEnd + 4 * 60 * 60 * 1000;
    });
    const upcoming = allClasses
      .filter((c) => c.status !== 'COMPLETED' && new Date(c.scheduledFor).getTime() >= now)
      .slice(0, 7);
    const recentCompleted = allClasses
      .filter((c) => c.status === 'COMPLETED')
      .slice(-5)
      .reverse();
    const completedCount = allClasses.filter((c) => c.status === 'COMPLETED').length;

    return {
      success: true,
      currentSession: current || null,
      upcomingSessions: upcoming,
      recentSessions: recentCompleted,
      stats: {
        sessionsCompleted: completedCount,
        totalSessions: allClasses.length,
      },
      // Full schedule, already fetched above to derive the tiles — returned so
      // the frontend doesn't need a second /schedule round trip for the same data.
      classes: allClasses,
    };
  } catch (err: any) {
    console.error('getParentChildDashboard Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = err.status || 403; return { success: false, error: err.message }; }
    set.status = err.status || 500; return { success: false, error: err.message };
  }
}

// Per-class attendance history for a linked child — same classifyAttendance()/
// classParticipantSessions math as the student/teacher self-attendance
// endpoints (controllers.ts), just authorized via assertParentOfChild instead
// of "this is my own attendance". A class only counts if the child was an
// actual enrolled participant of it (classEnrollments), same guard
// getStudentDetailForTeacher uses — sharing a batch isn't enough on its own
// (e.g. the child joined after this specific class already happened).
export async function getParentChildAttendance({ params, headers, set }: any) {
  try {
    const user = await requireParent(headers);
    const { childId } = params;
    await assertParentOfChild(user.id, childId);

    const emptySummary = { total: 0, present: 0, partial: 0, absent: 0, averagePercentage: 0 };

    const enrolledBatchIds = (await db.select({ batchId: batchStudents.batchId })
      .from(batchStudents).where(eq(batchStudents.studentId, childId))).map((r) => r.batchId);

    if (enrolledBatchIds.length === 0) {
      return { success: true, classes: [], summary: emptySummary };
    }

    const classRows = await db.select({
      classId: classes.id,
      batchId: classes.batchId,
      title: batches.name,
      subject: batches.subject,
      scheduledFor: classes.scheduledFor,
      duration: classes.duration,
    })
      .from(classes)
      .innerJoin(batches, eq(classes.batchId, batches.id))
      .where(and(inArray(classes.batchId, enrolledBatchIds), eq(classes.status, 'COMPLETED')));

    if (classRows.length === 0) {
      return { success: true, classes: [], summary: emptySummary };
    }

    const classIds = classRows.map((c) => c.classId);
    const [sessions, enrollmentRows] = await Promise.all([
      db.select().from(classParticipantSessions)
        .where(and(eq(classParticipantSessions.userId, childId), inArray(classParticipantSessions.classId, classIds))),
      db.select({ classId: classEnrollments.classId }).from(classEnrollments)
        .where(and(eq(classEnrollments.studentId, childId), inArray(classEnrollments.classId, classIds))),
    ]);
    const enrolledClassIds = new Set(enrollmentRows.map((e) => e.classId));

    const nowMs = Date.now();
    const secondsByClass = new Map<string, number>();
    for (const s of sessions) {
      const effectiveLeftAt = s.leftAt ?? nowMs;
      const seconds = Math.max(0, Math.round((effectiveLeftAt - s.joinedAt) / 1000));
      secondsByClass.set(s.classId, (secondsByClass.get(s.classId) || 0) + seconds);
    }

    const rows = classRows
      .filter((c) => enrolledClassIds.has(c.classId))
      .map((c) => {
        const totalSeconds = secondsByClass.get(c.classId) || 0;
        const classDurationSeconds = (c.duration || 60) * 60;
        const percentage = classDurationSeconds > 0
          ? Math.min(100, Math.round((totalSeconds / classDurationSeconds) * 1000) / 10)
          : 0;
        return {
          classId: c.classId,
          title: c.title,
          subject: c.subject,
          scheduledFor: c.scheduledFor,
          percentage,
          status: classifyAttendance(percentage),
        };
      })
      .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime());

    const summary = {
      total: rows.length,
      present: rows.filter((r) => r.status === 'PRESENT').length,
      partial: rows.filter((r) => r.status === 'PARTIAL').length,
      absent: rows.filter((r) => r.status === 'ABSENT').length,
      averagePercentage: rows.length
        ? Math.round((rows.reduce((s, r) => s + r.percentage, 0) / rows.length) * 10) / 10
        : 0,
    };

    return { success: true, classes: rows, summary };
  } catch (err: any) {
    console.error('getParentChildAttendance Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = err.status || 403; return { success: false, error: err.message }; }
    set.status = err.status || 500; return { success: false, error: err.message };
  }
}

// Parent classroom join — read-only observer of a class their linked child is
// actually enrolled in. Modeled on adminObserveRoom (controllers.ts): canPublish
// and canPublishData both false (no mic/cam/chat/whiteboard-data), canSubscribe
// true (sees video/audio + live chat feed). `name` is computed server-side from
// the CHILD's real name — never anything the client supplies — per the explicit
// requirement that this never be spoofable.
export async function parentJoinRoom({ params, headers, set }: any) {
  try {
    const user = await requireParent(headers);
    const { childId, classId } = params;
    await assertParentOfChild(user.id, childId);

    const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: 'Class not found.' };
    }
    const targetClass = classRecords[0];
    if (targetClass.status !== 'ACTIVE') {
      set.status = 400; return { success: false, error: 'This class is not currently live.' };
    }
    // Off by default per batch (see batches.parentsCanJoin) — the actual
    // enforcement point is this column on the class itself, copied from the
    // batch at schedule-generation time, same pattern as recordingEnabled.
    if (!targetClass.parentsCanJoin) {
      set.status = 403; return { success: false, error: 'Parents are not permitted to join this class live.' };
    }

    // Same dual enrollment check studentJoinRoom uses (batch membership, or a
    // direct classEnrollments row for standalone classes) — confirms the CHILD
    // (not just any child of this parent) is actually part of this specific class.
    const tRecords = await db.select().from(timetables).where(eq(timetables.classId, classId)).limit(1);
    let childIsEnrolled = false;
    if (tRecords.length > 0 && tRecords[0].batchId) {
      const rows = await db.select().from(batchStudents)
        .where(and(eq(batchStudents.batchId, tRecords[0].batchId), eq(batchStudents.studentId, childId))).limit(1);
      childIsEnrolled = rows.length > 0;
    } else {
      const rows = await db.select().from(classEnrollments)
        .where(and(eq(classEnrollments.classId, classId), eq(classEnrollments.studentId, childId))).limit(1);
      childIsEnrolled = rows.length > 0;
    }
    if (!childIsEnrolled) {
      set.status = 403; return { success: false, error: 'Your linked child is not part of this class.' };
    }

    const [childUser] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, childId)).limit(1);
    const childFirstName = (childUser?.fullName || 'Student').split(' ')[0];

    // Only one active class per user -- kick any stale room this parent's
    // identity is still marked as connected to elsewhere before minting a
    // token for this one.
    await enforceSingleActiveClass(user.id, 'PARENT', classId);

    const at = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: `${user.id}-parent`,
      name: `${childFirstName}'s parent`,
    });
    at.addGrant({
      roomJoin: true,
      room: classId,
      canPublish: false,
      canSubscribe: true,
      canPublishData: false,
      roomAdmin: false,
    });
    const token = await at.toJwt();

    return { success: true, ws_url: livekitUrl, token, whiteboardMode: targetClass.whiteboardMode };
  } catch (err: any) {
    console.error('parentJoinRoom Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = err.status || 403; return { success: false, error: err.message }; }
    set.status = err.status || 500; return { success: false, error: err.message };
  }
}
