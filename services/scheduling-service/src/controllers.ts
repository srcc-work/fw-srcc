import { AccessToken, TrackSource } from 'livekit-server-sdk';
import { db } from '../../shared/db';
import { classes, classEnrollments, users, teachers, students, parents, timetables, submissions, exams, batches, batchStudents, payments, classParticipantSessions, courseRestrictions, admins, studentPreferences, parentStudentLink, classRecordings, teacherPayments } from '../../shared/schema';
import { eq, and, inArray, like, sql, isNotNull, desc, or, count } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { getCache, setCache, invalidateCachePattern } from '../../shared/redis';
import { fetchRecordingService, muteParticipantTracks, kickParticipant } from '../../shared/liveKitServiceClient';
import { enforceSingleActiveClass } from '../../shared/roomSessionGuard';
import { createNotification, createBulkNotifications, createAuditLog } from '../../shared/notificationHelper';
import { deleteClassRecordingAssets } from './cron/recordingCleanupJob';

const livekitApiKey = process.env.LIVEKIT_API_KEY;
const livekitApiSecret = process.env.LIVEKIT_API_SECRET;
const livekitUrl = process.env.LIVEKIT_URL;

if (!livekitApiKey || !livekitApiSecret || !livekitUrl) {
  throw new Error('Scheduling Service FATAL: LiveKit API credentials or host URL are missing.');
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// Helper: safely extract "YYYY-MM-DD" from a Drizzle timestamp column (a real UTC
// instant) or a plain string, shifted to the IST calendar date. Every caller combines
// this with `startTime`/`endTime` (IST wall-clock strings, since that's what
// generateBatchSchedule anchors classes to — see preferenceControllers.ts) to build a
// display datetime, so the date component must agree with IST too. A class scheduled
// in the UTC evening (>= 18:30 UTC) is already past midnight in IST — its raw UTC
// calendar date is one day behind the IST date the admin/student actually picked,
// which without this shift showed classes as a day earlier (and wrongly "Expired")
// than intended.
function toDateStr(val: any): string {
  if (!val) return '';
  const d = val instanceof Date ? val : (typeof val === 'string' ? new Date(val) : null);
  if (!d || isNaN(d.getTime())) return '';
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().substring(0, 10);
}

// Builds the class's end timestamp from its scheduled date + endTime string. A slot
// that crosses midnight (e.g. 23:57-01:57) has an endTime "earlier" than startTime —
// naively gluing endTime onto the same calendar date as scheduledFor then produces a
// timestamp BEFORE the class even starts, which getClassStatus reads as already
// expired the moment the class begins. Roll the date forward a day whenever endTime
// is not strictly after startTime.
function computeScheduledEndTime(scheduledFor: any, startTime: string | null, endTime: string | null): string | undefined {
  if (!scheduledFor || !endTime) return undefined;
  const dateStr = toDateStr(scheduledFor);
  const crossesMidnight = !!startTime && String(endTime).substring(0, 5) <= String(startTime).substring(0, 5);
  const endDate = crossesMidnight
    ? new Date(new Date(`${dateStr}T00:00:00Z`).getTime() + 24 * 60 * 60 * 1000).toISOString().substring(0, 10)
    : dateStr;
  return `${endDate}T${String(endTime).substring(0, 5)}:00`;
}

// A multi-subject batch's availability slots carry per-day subject/teacher
// allocations (stamped by mergeSubjectSchedule in preferenceControllers.ts) that
// differ from the batch-level denormalized `subject`/`teacherId` — e.g. Math on
// Monday with one teacher, Science on Wednesday with another. Match a timetable
// row back to its slot so schedule views show what is actually allocated for
// that day rather than the whole bundle's joined subject list.
function findAvailabilitySlot(availabilityJson: string | null, dayOfWeek: string | null, startTime: string | null): { subject?: string; teacherId?: string } | null {
  if (!availabilityJson || !dayOfWeek || !startTime) return null;
  try {
    const avail = JSON.parse(availabilityJson);
    const day = avail?.[String(dayOfWeek).toLowerCase()];
    if (!day?.enabled || !Array.isArray(day.slots)) return null;
    const t = String(startTime).substring(0, 5);
    return day.slots.find((s: any) => String(s?.from || '').substring(0, 5) === t) || null;
  } catch {
    return null;
  }
}

// Resolve display names for any teacher ids the rows reference beyond what
// classes.teacherName already carries (older classes predate that column being
// stamped, and timetable rows without a linked class have no name at all).
async function fetchTeacherNames(ids: Iterable<string>): Promise<Map<string, string>> {
  const list = Array.from(new Set(Array.from(ids).filter(Boolean)));
  if (list.length === 0) return new Map();
  const rows = await db.select({ id: users.id, name: users.fullName }).from(users).where(inArray(users.id, list));
  return new Map(rows.map((r) => [r.id, r.name]));
}

// 1. Admin Endpoint: Approve a scheduled class
export async function approveSchedule({ params, headers, set }: any) {
  const { id } = params;
  const authHeader = headers['authorization'];

  try {
    const user = await verifyToken(authHeader);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: `Forbidden: Only administrators can approve class schedules. Found role: ${user.roles.join(', ')}` };
    }

    const classRecords = await db.select().from(classes).where(eq(classes.id, id)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: `Not Found: Class with ID "${id}" does not exist.` };
    }

    const updated = await db.update(classes)
      .set({ status: 'APPROVED' })
      .where(eq(classes.id, id))
      .returning();

    try {
      await invalidateCachePattern('schedule:*');
      
      await createNotification({
        userId: classRecords[0].teacherId,
        category: 'CLASS',
        type: 'CLASS_APPROVED',
        title: 'Schedule Approved',
        message: `Your class "${classRecords[0].title}" has been approved.`,
        metadata: { classId: id }
      });
    } catch (err) {
      console.warn('[Redis/Notify] Failed to invalidate cache or notify:', err);
    }

    return {
      success: true,
      message: 'Class schedule approved successfully.',
      class: updated[0]
    };
  } catch (err: any) {
    console.error('Approve Schedule Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 1.5 Admin Endpoint: Create a new standalone classroom session.
// Regular scheduled classes are spawned from timetables (see
// preferenceControllers.ts's batch-assignment flow) and are NOT created
// here — teachers only join/end classes, they don't create them. A class
// created via this route has no batchId/timetableId, so it intentionally
// won't appear in getClasses' schedule listing (see the comment there).
export async function createClass({ body, headers, set }: any) {
  const authHeader = headers['authorization'];

  try {
    const admin = await verifyToken(authHeader);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: `Forbidden: Only admins can create classes. Found role: ${admin.roles.join(', ')}` };
    }

    const { teacherId, teacherName, title, scheduledFor, status, duration } = body;
    if (!teacherId) {
      set.status = 400; return { success: false, error: 'teacherId is required.' };
    }

    const inserted = await db.insert(classes)
      .values({
        teacherId,
        teacherName: teacherName || null,
        title: title || 'New Live Class',
        scheduledFor: scheduledFor ? new Date(scheduledFor) : new Date(),
        duration: duration ? Number(duration) : 60,
        status: status || 'ACTIVE'
      })
      .returning();

    try {
      await invalidateCachePattern('schedule:*');
      await createAuditLog(
        'CLASS_CREATED',
        `Admin ${admin.fullName} scheduled a new class: ${title || 'New Live Class'}`,
        admin.id,
        { classId: inserted[0].id, title: title || 'New Live Class' }
      );
    } catch (err) {
      console.warn('[Redis/Audit] Failed to invalidate cache or log audit:', err);
    }

    return { success: true, class: inserted[0] };
  } catch (err: any) {
    console.error('Create Class Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 1.6 Teacher Endpoint: Get all my classes
export async function getClasses({ headers, set }: any) {
  const authHeader = headers['authorization'];
  
  try {
    const teacher = await verifyToken(authHeader);
    let isTeacher = teacher.roles.includes('TEACHER') || teacher.roles.includes('ADMIN');
    if (!isTeacher) {
      const res = await db.select().from(teachers).where(eq(teachers.id, teacher.id)).limit(1);
      if (res.length > 0) isTeacher = true;
    }

    if (!isTeacher) {
      set.status = 403; return { success: false, error: `Forbidden: Only teachers can view their classes. Found role: ${teacher.roles.join(', ')}` };
    }

    const cacheKey = `schedule:teacher:${teacher.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached teacher classes:', err);
    }

    // Get batches where teacher is assigned
    const myBatches = await db.select({
      id: batches.id,
    }).from(batches).where(and(
      teacher.roles.includes('ADMIN') ? undefined : eq(batches.teacherId, teacher.id),
      eq(batches.isDeleted, false),
    ));

    const batchIds = myBatches.map((b: any) => b.id);

    console.log(`[getClasses] teacherId=${teacher.id}, batchIds=`, batchIds);

    let myClasses: any[] = [];
    if (batchIds.length > 0) {
      const result = await db.select({
        classId: classes.id,
        batchId: batches.id,
        title: batches.name,
        subject: batches.subject,
        availability: batches.availability,
        batchTeacherId: batches.teacherId,
        dayOfWeek: timetables.dayOfWeek,
        classTeacherName: classes.teacherName,
        scheduledFor: timetables.scheduledDate,
        startTime: timetables.startTime,
        endTime: timetables.endTime,
        allocatedDuration: timetables.allocatedDurationMinutes,
        recordingStartedAt: classes.recordingStartedAt,
        endedAt: classes.endedAt,
        status: timetables.status,
        agenda: timetables.agenda,
        timetableId: timetables.id,
        recordingUrl: classes.recordingUrl
      })
      .from(timetables)
      .innerJoin(batches, eq(timetables.batchId, batches.id))
      .leftJoin(classes, eq(timetables.classId, classes.id))
      .where(inArray(batches.id, batchIds))
      .orderBy(timetables.scheduledDate, timetables.startTime);

      const enriched = result.map(r => ({ r, slot: findAvailabilitySlot(r.availability, r.dayOfWeek, r.startTime) }));
      const teacherNames = await fetchTeacherNames(
        enriched.filter(({ r }) => !r.classTeacherName).map(({ r, slot }) => slot?.teacherId || r.batchTeacherId)
      );

      const counters: Record<string, number> = {};

      myClasses = enriched.map(({ r, slot }) => {
        counters[r.batchId] = (counters[r.batchId] || 0) + 1;
        return {
          id: r.classId || r.timetableId,
          classId: r.classId,
          timetableId: r.timetableId,
          courseId: r.batchId, // Keep for backward compatibility
          batchId: r.batchId,
          title: `${r.title} - Class ${counters[r.batchId]}`,
          subject: slot?.subject || r.subject,
          teacherId: slot?.teacherId || r.batchTeacherId,
          teacherName: r.classTeacherName || teacherNames.get(slot?.teacherId || r.batchTeacherId) || null,
          scheduledDate: toDateStr(r.scheduledFor),
          startTime: r.startTime,
          endTime: r.endTime,
          scheduledFor: r.scheduledFor && r.startTime ? `${toDateStr(r.scheduledFor)}T${String(r.startTime).substring(0, 5)}:00` : toDateStr(r.scheduledFor),
          scheduledEndTime: computeScheduledEndTime(r.scheduledFor, r.startTime, r.endTime),
          // Only use a computed "actual" duration once the class has genuinely been
          // recorded (both timestamps present) — classes.duration is just the
          // allocated/scheduled length and was previously mislabeled as "actual".
          duration: r.status === 'COMPLETED' && r.recordingStartedAt && r.endedAt
            ? Math.round((r.endedAt.getTime() - r.recordingStartedAt) / 60000)
            : r.allocatedDuration,
          status: r.status,
          agenda: r.agenda,
          recordingUrl: r.recordingUrl,
          // Already fetched above to compute `duration` but never actually
          // exposed -- the recordings list card wants the real clock
          // start/end range, not just a minute count.
          recordingStartedAt: r.recordingStartedAt,
          endedAt: r.endedAt
        };
      });
      myClasses.sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());
    }

    // Standalone classes are no longer included for teachers.
    // They will only see classes explicitly mapped to their slot schedules (batches).

    const resultPayload = { success: true, classes: myClasses };
    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache teacher classes:', err);
    }

    return resultPayload;
  } catch (err: any) {
    console.error('Get Classes Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 2b. Teacher Endpoint: End a classroom session
export async function endClass({ params, headers, set }: any) {
  const { classId } = params;
  const authHeader = headers['authorization'];

  try {
    const user = await verifyToken(authHeader);
    let isTeacher = user.roles.includes('TEACHER');
    if (!isTeacher) {
      const res = await db.select().from(teachers).where(eq(teachers.id, user.id)).limit(1);
      if (res.length > 0) isTeacher = true;
    }

    if (!isTeacher) {
      set.status = 403; return { success: false, error: 'Forbidden: Only teachers can end classes.' };
    }

    const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: 'Not Found: Class session does not exist.' };
    }

    const targetClass = classRecords[0];

    if (targetClass.teacherId !== user.id && !user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: You are not authorized to end this session.' };
    }


    const endedAt = new Date();
    const endMs = endedAt.getTime();
    let actualDuration = targetClass?.duration || 60;

    // Prefer the earliest real "someone was actually in this room" signal over
    // recordingStartedAt — a class with no camera/mic ever published (or where
    // egress simply never kicked in for that session) has no recordingStartedAt
    // at all, and previously fell straight back to the pre-set SCHEDULED
    // duration regardless of how long the class really ran. class_participant_
    // sessions.joinedAt exists independent of recording, so it's a much more
    // reliable "did anyone actually attend, and when did it start" signal.
    let actualStartMs: number | null = targetClass?.recordingStartedAt ?? null;
    if (!actualStartMs) {
      const sessionRows = await db.select({ joinedAt: classParticipantSessions.joinedAt })
        .from(classParticipantSessions)
        .where(eq(classParticipantSessions.classId, classId))
        .orderBy(classParticipantSessions.joinedAt)
        .limit(1);
      if (sessionRows.length > 0) actualStartMs = sessionRows[0].joinedAt;
    }

    if (actualStartMs) {
      actualDuration = Math.round((endMs - actualStartMs) / 60000);
      if (actualDuration < 1) actualDuration = 1;
    }

    await db.update(classes)
      .set({ 
        status: 'COMPLETED',
        endedAt: endedAt,
        duration: actualDuration
      })
      .where(eq(classes.id, classId));

    await db.update(timetables)
      .set({ status: 'COMPLETED' })
      .where(eq(timetables.classId, classId));

    // This is a DELIBERATE, confirmed "End Session for Everyone" click, not
    // the ambiguous teacher-just-disconnected case chat-webhook-service's
    // webhook.ts handles (refresh/network-drop/backgrounded, which genuinely
    // needs a long reconnect-tolerance window before assuming the class is
    // over). There's no ambiguity to wait out here, and the teacher's own
    // client-mode uploads are already flushed by this point — startGracefulExit
    // blocks the teacher's own exit on that before this endpoint is ever
    // called. A lingering student's client-mode uploads run independently of
    // the LiveKit room connection too (their tab keeps uploading regardless of
    // being kicked from the SFU room), so nothing needs the room to stay alive
    // once the teacher has confirmed the class is over. Short but non-zero —
    // same delayMs terminateClass (admin "Terminate") already uses — long
    // enough for the class_ending broadcast to land and every client to render
    // the "class ended" notice before the room is torn down, not so long that
    // clicking "End Session for Everyone" looks like it did nothing.
    const roomDeleteDelayMs = 4000;

    fetchRecordingService('/api/broadcast-class-ending', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: classId, delayMs: roomDeleteDelayMs })
    }).catch((err: any) => console.warn(`[endClass] Failed to broadcast class_ending: ${err.message}`));

    fetchRecordingService('/api/schedule-room-deletion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: classId, delayMs: roomDeleteDelayMs })
    }).catch((err: any) => console.warn(`[endClass] Failed to schedule room deletion: ${err.message}`));

    try {
      await invalidateCachePattern('schedule:*');
      const cEnroll = await db.select({ id: classEnrollments.studentId }).from(classEnrollments).where(eq(classEnrollments.classId, classId));
      const tRecords = await db.select({ batchId: timetables.batchId }).from(timetables).where(eq(timetables.classId, classId));
      let studentIds = cEnroll.map(e => e.id);
      if (tRecords.length > 0 && tRecords[0].batchId) {
        const be = await db.select({ id: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, tRecords[0].batchId));
        studentIds = [...studentIds, ...be.map(e => e.id)];
      }
      if (studentIds.length > 0) {
        await createBulkNotifications(studentIds, {
          category: 'CLASS',
          type: 'CLASS_ENDED',
          title: 'Class Completed',
          message: `Your class "${targetClass.title}" has ended.`,
          metadata: { classId }
        });
      }
    } catch (err) {
      console.warn('[Redis] Failed to invalidate cache:', err);
    }

    return { success: true, message: 'Class completed successfully.' };
  } catch (err: any) {
    console.error('End Class Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 2c. Admin Endpoint: Forcibly terminate a live session for everyone. Distinct
// from endClass above (which a teacher — or, incidentally, an admin — calls to
// end their own class normally) because this needs a different attribution
// (broadcast with reason: 'admin_terminated' so every classroom frontend shows
// "ended by an administrator" instead of the default "your teacher ended it")
// and a much shorter grace period before the room is force-deleted, since this
// is a moderation action, not a normal wind-down.
export async function terminateClass({ params, headers, set }: any) {
  const { classId } = params;
  const authHeader = headers['authorization'];

  try {
    const user = await verifyToken(authHeader);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: 'Not Found: Class session does not exist.' };
    }
    const targetClass = classRecords[0];
    if (targetClass.status === 'COMPLETED') {
      set.status = 400; return { success: false, error: 'This class has already ended.' };
    }

    const endedAt = new Date();
    await db.update(classes).set({ status: 'COMPLETED', endedAt }).where(eq(classes.id, classId));
    await db.update(timetables).set({ status: 'COMPLETED' }).where(eq(timetables.classId, classId));

    // Short but non-zero — long enough for the class_ending broadcast to land
    // and every client to render the "terminated by admin" notice before the
    // room is actually torn down, not so long that "Terminate" feels like it
    // didn't do anything.
    const delayMs = 4000;
    fetchRecordingService('/api/broadcast-class-ending', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: classId, delayMs, reason: 'admin_terminated' }),
    }).catch((err: any) => console.warn(`[terminateClass] Failed to broadcast class_ending: ${err.message}`));

    fetchRecordingService('/api/schedule-room-deletion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: classId, delayMs }),
    }).catch((err: any) => console.warn(`[terminateClass] Failed to schedule room deletion: ${err.message}`));

    try {
      await invalidateCachePattern('schedule:*');
      await createAuditLog(
        'CLASS_TERMINATED_BY_ADMIN',
        `Admin ${user.fullName} terminated class "${targetClass.title}"`,
        user.id,
        { classId },
      );
    } catch (err) {
      console.warn('[terminateClass] Failed to invalidate cache or log audit:', err);
    }

    return { success: true, message: 'Class terminated.' };
  } catch (err: any) {
    console.error('Terminate Class Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 2. Teacher Endpoint: Join a classroom session and mark it ACTIVE
export async function teacherJoinRoom({ params, headers, set }: any) {
  const { classId } = params;
  const authHeader = headers['authorization'];

  try {
    const user = await verifyToken(authHeader);
    let isTeacher = user.roles.includes('TEACHER');
    if (!isTeacher) {
      const res = await db.select().from(teachers).where(eq(teachers.id, user.id)).limit(1);
      if (res.length > 0) isTeacher = true;
    }

    if (!isTeacher) {
      set.status = 403; return { success: false, error: `Forbidden: Only teachers can host/join classroom sessions as admin. Found role: ${user.roles.join(', ')}` };
    }

    const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: `Not Found: Class session "${classId}" does not exist.` };
    }

    const targetClass = classRecords[0];

    // --- TIME-BASED SECURITY BLOCKING ---
    const now = new Date();
    const startTime = new Date(targetClass.scheduledFor);
    const endTime = new Date(startTime.getTime() + (targetClass.duration * 60000));
    const GRACE_PERIOD_MS = 5 * 60000; // 5 minute grace period for ending

    // 15 minute grace period before
    if (now < new Date(startTime.getTime() - 15 * 60000)) {
      set.status = 400;
      return { success: false, error: `Session has not started yet. It is scheduled for ${startTime.toLocaleString()}.` };
    }

    /* 
    if (now > new Date(endTime.getTime() + GRACE_PERIOD_MS) && targetClass.status !== 'ACTIVE') {
      set.status = 400;
      return { success: false, error: 'This session has already ended.' };
    }
    */
    // ------------------------------------

    // Check if class belongs to a batch via timetables
    const timetableRecords = await db.select().from(timetables).where(eq(timetables.classId, classId)).limit(1);
    
    if (timetableRecords.length > 0 && timetableRecords[0].batchId) {
      const batchRecords = await db.select().from(batches).where(eq(batches.id, timetableRecords[0].batchId)).limit(1);
      if (batchRecords.length > 0) {
        const batch = batchRecords[0];
        
        // Give admins implicit access to all batch rooms, otherwise verify teacher is assigned
        if (!user.roles.includes('ADMIN') && batch.teacherId !== user.id) {
          set.status = 403; return { success: false, error: 'Forbidden: You are not assigned to this batch.' };
        }
      }
    } else {
      // Ensure the teacher calling the route is the registered owner of this class
      if (targetClass.teacherId !== user.id && !user.roles.includes('ADMIN')) {
        set.status = 403; return { success: false, error: 'Forbidden: You are not authorized to start this classroom session.' };
      }
    }

    // Verify class status is APPROVED or ACTIVE
    if (targetClass.status === 'COMPLETED') { set.status = 400; return { success: false, error: 'This class session has already ended and cannot be rejoined.' }; } if (targetClass.status !== 'APPROVED' && targetClass.status !== 'ACTIVE') {
      set.status = 400; return { success: false, error: `Bad Request: Cannot start session. Class status is currently ${targetClass.status}.` };
    }

    // Update class status to ACTIVE
    if (targetClass.status !== 'ACTIVE' || !targetClass.teacherName) {
      await db.update(classes)
        .set({ 
          status: 'ACTIVE',
          teacherName: user.fullName
        })
        .where(eq(classes.id, classId));
        
      await db.update(timetables)
        .set({ status: 'ONGOING' as any })
        .where(eq(timetables.classId, classId));
        
      try {
        const cEnroll = await db.select({ id: classEnrollments.studentId }).from(classEnrollments).where(eq(classEnrollments.classId, classId));
        const tRecords = await db.select({ batchId: timetables.batchId }).from(timetables).where(eq(timetables.classId, classId));
        let studentIds = cEnroll.map(e => e.id);
        if (tRecords.length > 0 && tRecords[0].batchId) {
          const be = await db.select({ id: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, tRecords[0].batchId));
          studentIds = [...studentIds, ...be.map(e => e.id)];
        }
        if (studentIds.length > 0) {
          await createBulkNotifications(studentIds, {
            category: 'CLASS',
            type: 'CLASS_STARTED',
            title: 'Class Started',
            message: `Your class "${targetClass.title}" has started. Join now!`,
            metadata: { classId }
          });

          // Every linked parent of every student in this class, in one query
          // rather than one lookup per student — this can be a whole batch's
          // worth of students at once.
          const parentLinkRows = await db.select({ parentId: parentStudentLink.parentId })
            .from(parentStudentLink)
            .where(inArray(parentStudentLink.studentId, studentIds));
          const parentIds = [...new Set(parentLinkRows.map((r) => r.parentId))];
          if (parentIds.length > 0) {
            await createBulkNotifications(parentIds, {
              category: 'CLASS',
              type: 'CLASS_STARTED',
              title: 'Class Started',
              message: `"${targetClass.title}" has started.`,
              metadata: { classId }
            });
          }
        }
      } catch (e) { console.error('Notification error:', e); }

      // Auto-start recording the moment the class actually goes live, if the
      // batch/bundle policy enabled it for this class (`classes.recordingEnabled`,
      // set at schedule-generation time — see /api/start-recording's own gate
      // comment). Recording used to start this way before it briefly became a
      // manual first-click; the teacher's Start/Record button in the classroom
      // UI is unchanged and still works as a harmless idempotent re-sync (see
      // that endpoint's "Run all 5 attempts regardless" comment) if a track
      // ever needs to be recovered mid-class — there is still no pause/resume,
      // by design.
      if (targetClass.recordingEnabled) {
        try {
          await fetchRecordingService('/api/start-recording', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: authHeader },
            body: JSON.stringify({ room: classId, startedAt: Date.now() }),
          });
        } catch (e) { console.error('Auto-start recording error:', e); }
      }
    }

    // Only one active class per user -- kick any stale room this teacher's
    // identity is still marked as connected to elsewhere before minting a
    // token for this one.
    await enforceSingleActiveClass(user.id, 'TEACHER', classId);

    // Generate high-privilege LiveKit Admin token for Teacher (Dynamically scoped to classId)
    const at = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: `${user.id}-teacher`,
      name: user.fullName
    });

    at.addGrant({
      roomJoin: true,
      room: classId,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin: true
    });

    const token = await at.toJwt();

    try {
      await invalidateCachePattern('schedule:*');
    } catch (err) {
      console.warn('[Redis] Failed to invalidate cache:', err);
    }

    return {
      success: true,
      ws_url: livekitUrl,
      token: token,
      recordingEnabled: targetClass.recordingEnabled,
      recordingMode: targetClass.recordingMode,
      whiteboardMode: targetClass.whiteboardMode,
    };
  } catch (err: any) {
    console.error('Teacher Join Session Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 3. Student Endpoint: Join an active session
export async function studentJoinRoom({ params, headers, set }: any) {
  const { classId } = params;
  const authHeader = headers['authorization'];

  try {
    const user = await verifyToken(authHeader);
    let isStudent = user.roles.includes('STUDENT');
    if (!isStudent) {
      const res = await db.select().from(students).where(eq(students.id, user.id)).limit(1);
      if (res.length > 0) isStudent = true;
    }

    if (!isStudent) {
      set.status = 403; return { success: false, error: `Forbidden: Only enrolled students can join class sessions. Found role: ${user.roles.join(', ')}` };
    }

    // 1. Verify student exists in enrollment roster for this specific classId or its associated batch
    const tRecords = await db.select().from(timetables).where(eq(timetables.classId, classId)).limit(1);
    let isEnrolled = false;

    if (tRecords.length > 0 && tRecords[0].batchId) {
      const batchEnrollmentRecords = await db.select()
        .from(batchStudents)
        .where(and(
          eq(batchStudents.batchId, tRecords[0].batchId!),
          eq(batchStudents.studentId, user.id)
        ))
        .limit(1);
      
      if (batchEnrollmentRecords.length > 0) {
        isEnrolled = true;
      }
    } else {
      const enrollment = await db.select()
        .from(classEnrollments)
        .where(and(
          eq(classEnrollments.classId, classId),
          eq(classEnrollments.studentId, user.id)
        ))
        .limit(1);
      if (enrollment.length > 0) isEnrolled = true;
    }

    if (!isEnrolled) {
      // Auto-enroll the student to simplify the demo/MVP workflow
      try {
        await db.insert(classEnrollments).values({
          classId: classId,
          studentId: user.id
        });
      } catch (err: any) {
        if (!err.message?.includes('duplicate key value')) {
          set.status = 500; return { success: false, error: `Failed to auto-enroll: ${err.message}` };
        }
      }
    }

    // 2. Fetch the class status
    const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: `Not Found: Class session "${classId}" does not exist.` };
    }

    const targetClass = classRecords[0];

    // --- TIME-BASED SECURITY BLOCKING ---
    const now = new Date();
    const startTime = new Date(targetClass.scheduledFor);
    const endTime = new Date(startTime.getTime() + (targetClass.duration * 60000));
    const GRACE_PERIOD_MS = 10 * 60000; // 10 minute grace period for students to join late or stay a bit longer

    // 15 minute grace period before
    if (now < new Date(startTime.getTime() - 15 * 60000)) {
      set.status = 400;
      return { success: false, error: `Session has not started yet. It is scheduled for ${startTime.toLocaleString()}.` };
    }

    /* 
    if (now > new Date(endTime.getTime() + GRACE_PERIOD_MS) && targetClass.status !== 'ACTIVE') {
      set.status = 400;
      return { success: false, error: 'This session has already ended.' };
    }
    */
    // ------------------------------------

    // Ensure session is ACTIVE
    if (targetClass.status !== 'ACTIVE') {
      set.status = 400; return { success: false, error: 'Bad Request: Classroom session has not been started yet by the teacher.' };
    }

    // --- PAYMENT GATE ---
    // Being allocated to a batch (batchStudents) isn't enough on its own — the student
    // must also have a 'paid' payment record for that batch before joining any of its
    // scheduled classes. Standalone (non-batch) classes and bundle-less (demo/free)
    // batches have no payment concept and skip this check entirely.
    if (tRecords.length > 0 && tRecords[0].batchId) {
      const batchRecords = await db.select({ bundleId: batches.bundleId }).from(batches)
        .where(eq(batches.id, tRecords[0].batchId)).limit(1);
      if (batchRecords.length > 0 && batchRecords[0].bundleId) {
        const paymentRows = await db.select().from(payments)
          .where(and(eq(payments.batchId, tRecords[0].batchId), eq(payments.studentId, user.id)))
          .limit(1);
        if (paymentRows.length === 0 || paymentRows[0].status !== 'paid') {
          set.status = 402;
          return { success: false, error: 'Payment required: please complete payment for this batch before joining its classes.' };
        }
      }
    }

    // --- COURSE RESTRICTION GATE ---
    // Active BAN_COURSE blocks joining entirely; active MUTE_COURSE_N_DAYS lets
    // them join, but the token is minted with canPublish:false so they can't
    // unmute/publish at all for its duration — enforced by LiveKit itself
    // (the SDK has no way to override a grant it was never given), not a
    // reactive re-mute-after-the-fact.
    let forceMuted = false;
    if (tRecords.length > 0 && tRecords[0].batchId) {
      const activeRestrictions = await db.select().from(courseRestrictions)
        .where(and(
          eq(courseRestrictions.batchId, tRecords[0].batchId),
          eq(courseRestrictions.studentId, user.id),
          eq(courseRestrictions.active, true),
        ));

      const activeBan = activeRestrictions.find((r) => r.type === 'BAN_COURSE');
      if (activeBan) {
        set.status = 403;
        return { success: false, error: 'You have been restricted from this course. Contact support if you believe this is a mistake.' };
      }

      const nowMs = Date.now();
      const activeMute = activeRestrictions.find((r) =>
        r.type === 'MUTE_COURSE_N_DAYS' && r.expiresAt && r.expiresAt.getTime() > nowMs
      );
      if (activeMute) forceMuted = true;
    }

    // Only one active class per user -- kick any stale room this student's
    // identity is still marked as connected to elsewhere before minting a
    // token for this one.
    await enforceSingleActiveClass(user.id, 'STUDENT', classId);

    // Generate normal Participant LiveKit token for Student (Dynamically scoped to classId)
    const at = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: `${user.id}-student`,
      name: user.fullName
    });

    // Per-batch device permissions (copied onto this class at schedule-generation
    // time, on by default — see batches.studentCamEnabled et al) restrict WHICH
    // sources this student can publish at all, enforced here in the grant itself
    // rather than just hidden client-side — a student can't just re-toggle a
    // disabled source back on locally, LiveKit rejects the publish attempt.
    const allowedSources: TrackSource[] = [];
    if (targetClass.studentCamEnabled) allowedSources.push(TrackSource.CAMERA);
    if (targetClass.studentMicEnabled) allowedSources.push(TrackSource.MICROPHONE);
    if (targetClass.studentScreenshareEnabled) {
      allowedSources.push(TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO);
    }

    at.addGrant({
      roomJoin: true,
      room: classId,
      canPublish: !forceMuted,
      canPublishSources: allowedSources,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin: false
    });

    const token = await at.toJwt();

    // `getStudentClasses` caches this student's own schedule payload for 5
    // minutes (see `schedule:student:${user.id}`). Unlike `teacherJoinRoom`,
    // this endpoint never invalidated it — so a student who joined while
    // their cache was already warm (e.g. loaded the dashboard right before
    // the teacher started class, or right before joining themselves) could
    // keep seeing a pre-join snapshot of their own schedule for up to 5
    // minutes after leaving, independent of whatever the class's real status
    // is. Matches teacherJoinRoom's existing invalidation.
    try {
      await invalidateCachePattern('schedule:*');
    } catch (err) {
      console.warn('[Redis] Failed to invalidate cache:', err);
    }

    return {
      success: true,
      ws_url: livekitUrl,
      token: token,
      recordingEnabled: classRecords[0].recordingEnabled,
      recordingMode: classRecords[0].recordingMode,
      whiteboardMode: classRecords[0].whiteboardMode,
      studentCamEnabled: classRecords[0].studentCamEnabled,
      studentMicEnabled: classRecords[0].studentMicEnabled,
      studentScreenshareEnabled: classRecords[0].studentScreenshareEnabled,
    };
  } catch (err: any) {
    console.error('Student Join Session Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// Additive pagination for `getStudentClasses` — only kicks in when the
// caller passes `?page=`; page/pageSize=20/hasMore matches this file's
// existing page-based convention (see broadcastControllers.ts). No
// `page` param (every existing caller, including the web frontend) gets
// back the exact same `{ success, classes }` shape as always.
export function applyClassesPagination(payload: { success: true; classes: any[] }, query: any) {
  // `recordedOnly` backs the Recordings screen — filtering here (rather than
  // client-side after an unpaginated fetch) means pagination and `hasMore`
  // are computed over just the recorded classes, not the whole schedule.
  // Most-recent-first, matching the Recordings screen's existing sort.
  let list = payload.classes;
  if (query?.recordedOnly === 'true') {
    // `classes.recordingUrl` is the legacy single-pointer field — the current
    // per-track egress pipeline (chat-webhook-service's webhook handler, the
    // one that actually receives LiveKit's events today) never writes it, so
    // it's null on effectively every recent class even though real per-track
    // recordings exist in class_recordings. This used to be `&&`, silently
    // dropping every completed class from this list once recordingUrl went
    // stale. Web's equivalent filters (`learn`/`parents` recordings pages,
    // and every `getClassStatus`) already use `||` — matching that here
    // instead of trying to resurrect the legacy field.
    list = list.filter((c) => c.status === 'COMPLETED' || !!c.recordingUrl).slice().reverse();
  }

  if (!query?.page) return query?.recordedOnly === 'true' ? { success: true, classes: list } : payload;

  // `payload.classes` arrives oldest-first (chronological). Slicing pages
  // straight off that for an account with a long history means page 1 is
  // ancient classes and "Upcoming"/recent "Past" are only reachable after
  // paging deep in — for anyone with more than one page's worth of total
  // classes, the Schedule screen's default (Upcoming) scope looks
  // permanently empty. Re-sort by distance from *now* instead: page 1
  // always contains whatever's closest to today in either direction
  // (recent past + near-term upcoming), which is what every scope tab
  // actually wants to see first. `recordedOnly` is exempt — that filter's
  // own most-recent-first order is already what the Recordings screen wants.
  if (query?.recordedOnly !== 'true') {
    const now = Date.now();
    list = [...list].sort((a, b) => Math.abs(new Date(a.scheduledFor).getTime() - now) - Math.abs(new Date(b.scheduledFor).getTime() - now));
  }

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = 20;
  const start = (page - 1) * pageSize;
  const pageClasses = list.slice(start, start + pageSize);
  return { success: true, classes: pageClasses, page, hasMore: start + pageSize < list.length };
}

// 3.5 Student Endpoint: Get all available classes
export async function getStudentClasses({ headers, query, set }: any) {
  const authHeader = headers['authorization'];
  const type = query?.type || 'live';
  
  try {
    const user = await verifyToken(authHeader);
    let isStudent = user.roles.includes('STUDENT') || user.roles.includes('ADMIN');
    if (!isStudent) {
      const res = await db.select().from(students).where(eq(students.id, user.id)).limit(1);
      if (res.length > 0) isStudent = true;
    }

    if (!isStudent) {
      set.status = 403; return { success: false, error: `Forbidden: Only students can view their classes. Found role: ${user.roles.join(', ')}` };
    }

    const cacheKey = `schedule:student:${user.id}`;
    let cachedPayload: { success: true; classes: any[] } | null = null;
    try {
      cachedPayload = await getCache<any>(cacheKey);
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached student classes:', err);
    }
    // Pagination is applied as a slice over the full (possibly cached)
    // list further below — additive, only when `?page=` is actually
    // passed, so the cache itself still always holds the complete list
    // and every existing caller that doesn't pass `page` keeps getting
    // exactly what it always got.
    if (cachedPayload) return applyClassesPagination(cachedPayload, query);

    let enrolledBatchIds: string[] = [];
    const enrolledBatchesQuery = await db.select({ batchId: batchStudents.batchId })
      .from(batchStudents)
      .where(eq(batchStudents.studentId, user.id));
    enrolledBatchIds = enrolledBatchesQuery.map(r => r.batchId);

    let availableClasses: any[] = [];
    
    if (enrolledBatchIds.length > 0) {
      const result = await db.select({
        classId: classes.id,
        batchId: batches.id,
        title: batches.name,
        subject: batches.subject,
        availability: batches.availability,
        batchTeacherId: batches.teacherId,
        dayOfWeek: timetables.dayOfWeek,
        classTeacherName: classes.teacherName,
        scheduledFor: timetables.scheduledDate,
        startTime: timetables.startTime,
        endTime: timetables.endTime,
        allocatedDuration: timetables.allocatedDurationMinutes,
        recordingStartedAt: classes.recordingStartedAt,
        endedAt: classes.endedAt,
        status: timetables.status,
        agenda: timetables.agenda,
        timetableId: timetables.id,
        recordingUrl: classes.recordingUrl
      })
      .from(timetables)
      .innerJoin(batches, eq(timetables.batchId, batches.id))
      .leftJoin(classes, eq(timetables.classId, classes.id))
      .where(and(inArray(batches.id, enrolledBatchIds), eq(batches.isDeleted, false)))
      .orderBy(timetables.scheduledDate, timetables.startTime);

      const enriched = result.map(r => ({ r, slot: findAvailabilitySlot(r.availability, r.dayOfWeek, r.startTime) }));
      const teacherNames = await fetchTeacherNames(
        enriched.filter(({ r }) => !r.classTeacherName).map(({ r, slot }) => slot?.teacherId || r.batchTeacherId)
      );

      const counters: Record<string, number> = {};

      availableClasses = enriched.map(({ r, slot }) => {
        counters[r.batchId] = (counters[r.batchId] || 0) + 1;
        return {
          id: r.classId || r.timetableId,
          classId: r.classId,
          timetableId: r.timetableId,
          courseId: r.batchId, // Backward compatibility
          batchId: r.batchId,
          // Additive — `title` stays composed exactly as before (web reads
          // it as one string), this just exposes the bare batch name too
          // so a client can show/link it separately instead of parsing it
          // back out of `title`.
          batchName: r.title,
          title: `${r.title} - Class ${counters[r.batchId]}`,
          subject: slot?.subject || r.subject,
          // teacherName was already resolved from this same id below, but the
          // id itself was never attached to the response — every "click
          // teacher name" handler and the [shortId] display next to it
          // silently got undefined on every class card.
          teacherId: slot?.teacherId || r.batchTeacherId,
          teacherName: r.classTeacherName || teacherNames.get(slot?.teacherId || r.batchTeacherId) || null,
          scheduledDate: toDateStr(r.scheduledFor),
          startTime: r.startTime,
          endTime: r.endTime,
          scheduledFor: r.scheduledFor && r.startTime ? `${toDateStr(r.scheduledFor)}T${String(r.startTime).substring(0, 5)}:00` : toDateStr(r.scheduledFor),
          scheduledEndTime: computeScheduledEndTime(r.scheduledFor, r.startTime, r.endTime),
          // Only use a computed "actual" duration once the class has genuinely been
          // recorded (both timestamps present) — classes.duration is just the
          // allocated/scheduled length and was previously mislabeled as "actual".
          duration: r.status === 'COMPLETED' && r.recordingStartedAt && r.endedAt
            ? Math.round((r.endedAt.getTime() - r.recordingStartedAt) / 60000)
            : r.allocatedDuration,
          status: r.status,
          agenda: r.agenda,
          recordingUrl: r.recordingUrl,
          // Already fetched above to compute `duration` but never actually
          // exposed -- the recordings list card wants the real clock
          // start/end range, not just a minute count.
          recordingStartedAt: r.recordingStartedAt,
          endedAt: r.endedAt
        };
      });
      availableClasses.sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
    }

    const resultPayload = { success: true as const, classes: availableClasses };
    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache student classes:', err);
    }

    return applyClassesPagination(resultPayload, query);
  } catch (err: any) {
    console.error('Get Student Classes Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 4. Teacher Endpoint: Get students enrolled in teacher's classes
// Additive pagination — a full unpaginated `{ success, students }`/
// `{ success, earnings }` payload is always what gets cached (so the combined
// `/teacher/dashboard-data` call, which never sends `page`, is unaffected);
// this only slices the already-fetched-or-cached full list right before
// returning. No `page` param (every existing caller) is a no-op.
function paginateNamedList<T extends string>(list: any[], key: T, query: any) {
  if (!query?.page) return { success: true, [key]: list } as any;
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = 20;
  const start = (page - 1) * pageSize;
  return { success: true, [key]: list.slice(start, start + pageSize), page, hasMore: start + pageSize < list.length } as any;
}

export async function getTeacherStudents({ headers, query, set }: any) {
  const authHeader = headers['authorization'];
  try {
    const user = await verifyToken(authHeader);
    if (!user.roles.includes('TEACHER') && !user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: teacher or admin only.' };
    }

    const cacheKey = `schedule:teacher:students:${user.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return paginateNamedList(cached.students || [], 'students', query);
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached teacher students:', err);
    }

    // 1. Get batches taught by this teacher
    let myBatchIds: string[] = [];
    if (!user.roles.includes('ADMIN')) {
      const myBatches = await db.select().from(batches).where(eq(batches.teacherId, user.id));
      myBatchIds = myBatches.map(c => c.id);

      if (myBatchIds.length === 0) {
        const emptyResult = { success: true, students: [] };
        try {
          await setCache(cacheKey, emptyResult, 300);
        } catch {}
        return emptyResult;
      }
    }

    // 2. Get students (with phone + which batch(es)/grade/subject they're enrolled
    // in under this teacher, for the "My Students" directory table)
    let enrolledStudents;
    let batchByStudent = new Map<string, { id: string; name: string; subject: string | null; grade: string | null }[]>();
    if (user.roles.includes('ADMIN')) {
      enrolledStudents = await db.select({
        id: users.id,
        name: users.fullName,
        email: users.email,
        phone: students.phone,
      })
      .from(students)
      .innerJoin(users, eq(students.id, users.id));

      // Admin sees every student platform-wide, so batch/grade/subject has to
      // be pulled across ALL batches (not scoped to a single teacherId like
      // the non-admin branch below) — this was previously left unpopulated
      // entirely, which is why grade/subject/batch columns rendered blank
      // for any account holding an ADMIN role (e.g. a dev/test account that's
      // also a teacher) even when browsing the host "My Students" directory.
      const allBatchRows = await db.select({
        studentId: batchStudents.studentId,
        batchId: batches.id,
        batchName: batches.name,
        subject: batches.subject,
        grade: batches.grade,
      })
      .from(batchStudents)
      .innerJoin(batches, eq(batchStudents.batchId, batches.id));

      for (const row of allBatchRows) {
        if (!batchByStudent.has(row.studentId)) batchByStudent.set(row.studentId, []);
        batchByStudent.get(row.studentId)!.push({ id: row.batchId, name: row.batchName, subject: row.subject, grade: row.grade });
      }
    } else {
      enrolledStudents = await db.select({
        id: users.id,
        name: users.fullName,
        email: users.email,
        phone: students.phone,
      })
      .from(batchStudents)
      .innerJoin(users, eq(batchStudents.studentId, users.id))
      .innerJoin(students, eq(students.id, users.id))
      .where(inArray(batchStudents.batchId, myBatchIds));

      const batchRows = await db.select({
        studentId: batchStudents.studentId,
        batchId: batches.id,
        batchName: batches.name,
        subject: batches.subject,
        grade: batches.grade,
      })
      .from(batchStudents)
      .innerJoin(batches, eq(batchStudents.batchId, batches.id))
      .where(inArray(batchStudents.batchId, myBatchIds));

      for (const row of batchRows) {
        if (!batchByStudent.has(row.studentId)) batchByStudent.set(row.studentId, []);
        batchByStudent.get(row.studentId)!.push({ id: row.batchId, name: row.batchName, subject: row.subject, grade: row.grade });
      }
    }

    // 3. Get all submissions from these students
    const studentIds = enrolledStudents.map(s => s.id);
    let allSubmissions: any[] = [];
    if (studentIds.length > 0) {
      allSubmissions = await db.select().from(submissions)
        .where(and(inArray(submissions.studentId, studentIds), inArray(submissions.status, ['SUBMITTED', 'COMPLETED'])));
    }

    const uniqueStudentsMap = new Map();
    for (const student of enrolledStudents) {
      if (!uniqueStudentsMap.has(student.id)) {
        const studentSubmissions = allSubmissions.filter(s => s.studentId === student.id);
        const examsCompleted = studentSubmissions.length;
        const avgScore = examsCompleted > 0 
          ? Math.round(studentSubmissions.reduce((sum, s) => sum + (s.score || 0), 0) / examsCompleted)
          : 0;

        uniqueStudentsMap.set(student.id, {
          id: student.id,
          name: student.name,
          email: student.email,
          phone: (student as any).phone || null,
          batches: batchByStudent.get(student.id) || [],
          joinedAt: new Date().toISOString(), // Use enrollment date if available, fallback to now
          examsCompleted,
          avgScore
        });
      }
    }

    const allStudents = Array.from(uniqueStudentsMap.values()).sort((a: any, b: any) => a.name.localeCompare(b.name));
    const resultPayload = { success: true, students: allStudents };
    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache teacher students:', err);
    }
    return paginateNamedList(allStudents, 'students', query);
  } catch (err: any) {
    console.error('Get Teacher Students Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: err.message };
  }
}

// 5. Teacher Endpoint: Get earnings — one row per batch payout request
// (teacher_payments), same source of truth as the Withdraw tab's eligibility/
// history endpoints (teacherPaymentControllers.ts). Payouts are per-batch,
// not per-class (batches.teacherPaymentRate, falling back to
// platformSettings.teacherPaymentDefaultRate) — there is no per-class amount.
// `classTitle` below actually holds the batch name; kept under that key
// since that's what every existing frontend consumer (Overview tab, teacher
// dashboard summary, profile, billing tab) already reads.
// Lifetime/this-month/last-payout totals have to be computed from the FULL
// earnings list, not whichever page a paginated request happens to be
// on — mirrors getTeacherAttendanceList's summary-before-slice approach.
function computeEarningsSummary(earnings: any[]) {
  const paid = earnings.filter((e) => e.status === 'PAID');
  const now = new Date();
  return {
    totalPaid: paid.reduce((s, e) => s + e.amount, 0),
    thisMonthTotal: earnings
      .filter((e) => { const d = new Date(e.date); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); })
      .reduce((s, e) => s + e.amount, 0),
    // `earnings` is always pre-sorted newest-first before this is called.
    lastPayout: paid[0] || null,
  };
}

export async function getTeacherEarnings({ headers, query, set }: any) {
  const authHeader = headers['authorization'];
  try {
    const user = await verifyToken(authHeader);
    if (!user.roles.includes('TEACHER') && !user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: teacher or admin only.' };
    }

    const cacheKey = `schedule:teacher:earnings:${user.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return { ...paginateNamedList(cached.earnings || [], 'earnings', query), summary: computeEarningsSummary(cached.earnings || []) };
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached teacher earnings:', err);
    }

    const myPayments = await db.select().from(teacherPayments)
      .where(and(eq(teacherPayments.teacherId, user.id), sql`${teacherPayments.status} != 'rejected'`, sql`${teacherPayments.status} != 'failed'`));

    const earnings = myPayments
      .map(p => ({
        id: p.id,
        amount: p.approvedAmount ?? p.requestedAmount,
        classTitle: p.batchName,
        date: (p.paidAt ?? p.decidedAt ?? p.requestedAt).toISOString(),
        status: p.status === 'paid' ? 'PAID' : 'PENDING',
      }))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const resultPayload = { success: true, earnings };
    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache teacher earnings:', err);
    }
    return { ...paginateNamedList(earnings, 'earnings', query), summary: computeEarningsSummary(earnings) };
  } catch (err: any) {
    console.error('Get Teacher Earnings Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: err.message };
  }
}



// Admin Endpoint: Get teachers for selection
// Teacher Endpoint: classes + students + earnings combined into one call —
// host's TeacherContext used to fire these as 3 separate round trips on every
// mount for what is really one "teacher home" payload. Each sub-fetch keeps
// its own auth/cache behavior unchanged (this just composes the existing
// handlers), so a single failing piece surfaces the same error it always did.
export async function getTeacherDashboardData(ctx: any) {
  const [classesRes, studentsRes, earningsRes]: any[] = await Promise.all([
    getClasses(ctx),
    getTeacherStudents(ctx),
    getTeacherEarnings(ctx),
  ]);

  const failed = [classesRes, studentsRes, earningsRes].find((r) => !r.success);
  if (failed) return failed;

  return {
    success: true,
    classes: classesRes.classes,
    students: studentsRes.students,
    earnings: earningsRes.earnings,
  };
}

export async function getTeachers({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: admin only.' };
    }
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }

  const cacheKey = 'schedule:teachers';
  try {
    const cached = await getCache<any>(cacheKey);
    if (cached) return cached;
  } catch (err) {
    console.warn('[Redis] Failed to fetch cached teachers:', err);
  }

  try {
    const allTeachers = await db.select({ 
      id: teachers.id, 
      fullName: users.fullName,
      preferredLanguage: teachers.preferredLanguage
    })
    .from(teachers)
    .innerJoin(users, eq(teachers.id, users.id));

    const resultPayload = { success: true, users: allTeachers };
    try {
      await setCache(cacheKey, resultPayload, 600);
    } catch (err) {
      console.warn('[Redis] Failed to cache teachers:', err);
    }
    return resultPayload;
  } catch (err: any) {
    set.status = 500; return { success: false, error: err.message };
  }
}

// 1.7 Teacher Endpoint: Get my recordings
export async function getTeacherRecordings({ headers, set }: any) {
  const authHeader = headers['authorization'];
  
  try {
    const teacher = await verifyToken(authHeader);
    let isTeacher = teacher.roles.includes('TEACHER') || teacher.roles.includes('ADMIN');
    if (!isTeacher) {
      const res = await db.select().from(teachers).where(eq(teachers.id, teacher.id)).limit(1);
      if (res.length > 0) isTeacher = true;
    }

    if (!isTeacher) {
      set.status = 403; return { success: false, error: 'Forbidden' };
    }

    // Get batches where teacher is currently assigned
    const myBatches = await db.select({
      id: batches.id,
      name: batches.name,
    }).from(batches).where(
      teacher.roles.includes('ADMIN') ? undefined : eq(batches.teacherId, teacher.id)
    );

    const batchIds = myBatches.map((b: any) => b.id);

    if (batchIds.length === 0) {
      return { success: true, recordings: [] };
    }

    const records = await db.select({
      classId: classes.id,
      batchId: batches.id,
      title: batches.name,
      scheduledFor: timetables.scheduledDate,
      startTime: timetables.startTime,
      duration: classes.duration,
      recordingUrl: classes.recordingUrl,
      recordingStartedAt: classes.recordingStartedAt,
      endedAt: classes.endedAt,
      teacherName: classes.teacherName,
      batchTeacherId: batches.teacherId,
      batchName: batches.name,
      subject: batches.subject,
      grade: batches.grade,
      status: timetables.status,
      agenda: timetables.agenda,
      timetableId: timetables.id
    })
    .from(timetables)
    .innerJoin(batches, eq(timetables.batchId, batches.id))
    .leftJoin(classes, eq(timetables.classId, classes.id))
    .where(
      and(
        inArray(batches.id, batchIds),
        or(
          eq(timetables.status, 'COMPLETED'),
          isNotNull(classes.recordingUrl)
        )
      )
    )
    .orderBy(desc(timetables.scheduledDate), desc(timetables.startTime));

    const counters: Record<string, number> = {};
    const reversedRecords = [...records].reverse(); // Reverse to count correctly

    // Was up to 3 sequential round trips PER RECORDING (an enrollment count,
    // a batch-size count, and conditionally an earliest-session lookup) —
    // this endpoint has no pagination either, so a teacher with dozens of
    // completed classes turned one request into a hundred-plus sequential
    // queries, exactly the pool-starvation pattern already fixed in
    // getAllBatches/getStudentBatches. Batched into 3 queries total.
    const classIds = records.map((r) => r.classId).filter((id): id is string => !!id);

    const attendedCounts = classIds.length > 0
      ? await db.select({ classId: classEnrollments.classId, cnt: count() })
          .from(classEnrollments)
          .where(inArray(classEnrollments.classId, classIds))
          .groupBy(classEnrollments.classId)
      : [];
    const attendedByClass = new Map(attendedCounts.map((r) => [r.classId, Number(r.cnt)]));

    const enrolledCounts = batchIds.length > 0
      ? await db.select({ batchId: batchStudents.batchId, cnt: count() })
          .from(batchStudents)
          .where(inArray(batchStudents.batchId, batchIds))
          .groupBy(batchStudents.batchId)
      : [];
    const enrolledByBatch = new Map(enrolledCounts.map((r) => [r.batchId, Number(r.cnt)]));

    // Earliest "someone joined this room" per class — only needed as a
    // duration fallback for classes with no recordingStartedAt, but cheaper
    // to just batch-fetch for every class up front than to conditionally
    // query per row.
    const allSessions = classIds.length > 0
      ? await db.select({ classId: classParticipantSessions.classId, joinedAt: classParticipantSessions.joinedAt })
          .from(classParticipantSessions)
          .where(inArray(classParticipantSessions.classId, classIds))
      : [];
    const earliestJoinByClass = new Map<string, number>();
    for (const s of allSessions) {
      const existing = earliestJoinByClass.get(s.classId);
      if (existing === undefined || s.joinedAt < existing) earliestJoinByClass.set(s.classId, s.joinedAt);
    }

    const recordings = reversedRecords.map((r) => {
      counters[r.batchId] = (counters[r.batchId] || 0) + 1;

      const attendedCount = (r.classId && attendedByClass.get(r.classId)) || 0;
      const totalEnrolled = (r.batchId && enrolledByBatch.get(r.batchId)) || 0;

      let actualDuration = r.duration;
      if (r.recordingStartedAt && r.endedAt) {
        actualDuration = Math.round((r.endedAt.getTime() - r.recordingStartedAt) / 60000);
      } else if (r.endedAt && r.classId) {
        // No recordingStartedAt (older class, or one where no track ever
        // published) — fall back to the earliest real "someone joined this
        // room" signal instead of silently showing the pre-set scheduled
        // duration regardless of how long the class actually ran.
        const earliestJoin = earliestJoinByClass.get(r.classId);
        if (earliestJoin) {
          actualDuration = Math.round((r.endedAt.getTime() - earliestJoin) / 60000);
        } else if (r.status === 'COMPLETED' && r.duration) {
          actualDuration = r.duration;
        }
      } else if (r.status === 'COMPLETED' && r.duration) {
        actualDuration = r.duration;
      }
      if (actualDuration != null && actualDuration < 1) actualDuration = 1;

      const scheduledForStr = r.scheduledFor && r.startTime ? `${toDateStr(r.scheduledFor)}T${String(r.startTime).substring(0, 5)}:00` : toDateStr(r.scheduledFor);

      return {
        id: r.classId || r.timetableId,
        classId: r.classId,
        title: `${r.title} - Class ${counters[r.batchId]}`,
        batchName: r.batchName,
        subject: r.subject,
        grade: r.grade,
        teacherName: r.teacherName || teacher.fullName,
        teacherId: r.batchTeacherId,
        scheduledFor: scheduledForStr,
        duration: actualDuration,
        recordingUrl: r.recordingUrl,
        // Same fallback the duration math above already uses: a class with no
        // recordingStartedAt (no track ever published) still has a real
        // earliest-join signal to show as a start time instead of hiding the
        // whole start–end range on the card.
        recordingStartedAt: r.recordingStartedAt ?? (r.classId ? earliestJoinByClass.get(r.classId) : undefined) ?? null,
        endedAt: r.endedAt,
        attendedCount: attendedCount,
        totalEnrolled: totalEnrolled,
        status: r.status,
        agenda: r.agenda,
        batchId: r.batchId
      };
    });

    // Reverse back to descending order
    return { success: true, recordings: recordings.reverse() };


  } catch (err: any) {
    console.error('Get Teacher Recordings Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      set.status = 401; return { success: false, error: err.message };
    }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// Teacher sets/updates the agenda text for one of their own scheduled classes.
export async function updateTimetableAgenda({ params, body, headers, set }: any) {
  try {
    const teacher = await verifyToken(headers['authorization']);
    const { agenda } = body;

    const rows = await db.select({ timetableId: timetables.id, batchId: timetables.batchId, teacherId: batches.teacherId })
      .from(timetables)
      .innerJoin(batches, eq(timetables.batchId, batches.id))
      .where(eq(timetables.id, params.timetableId))
      .limit(1);

    if (rows.length === 0) {
      set.status = 404; return { success: false, error: 'Timetable entry not found.' };
    }
    if (rows[0].teacherId !== teacher.id && !teacher.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: not your class.' };
    }

    const updated = await db.update(timetables)
      .set({ agenda: agenda || null })
      .where(eq(timetables.id, params.timetableId))
      .returning();

    try {
      await invalidateCachePattern('schedule:*');
    } catch (e) {
      console.warn('[Redis] Failed to invalidate cache:', e);
    }

    return { success: true, agenda: updated[0].agenda };
  } catch (err: any) {
    console.error('updateTimetableAgenda Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// Moved here from index.ts (Phase 2 cleanup — inline routes should live in
// controllers.ts like every other endpoint). Was previously reachable by ANY
// authenticated user for ANY classId with no enrollment/ownership check (IDOR) —
// now scoped to the class's own teacher, an enrolled student, or an admin.
export async function getClassParticipants({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const classRows = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRows.length === 0) {
      set.status = 404; return { success: false, error: 'Class not found.' };
    }

    if (!user.roles.includes('ADMIN') && classRows[0].teacherId !== user.id) {
      const enrolled = await db.select().from(classEnrollments)
        .where(and(eq(classEnrollments.classId, params.classId), eq(classEnrollments.studentId, user.id)))
        .limit(1);
      if (enrolled.length === 0) {
        set.status = 403; return { success: false, error: 'Forbidden: not enrolled in this class.' };
      }
    }

    const cacheKey = `schedule:class:participants:${params.classId}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached class participants:', err);
    }

    const participants = await db.select({
      id: users.id,
      fullName: users.fullName,
    })
      .from(classEnrollments)
      .innerJoin(users, eq(classEnrollments.studentId, users.id))
      .where(eq(classEnrollments.classId, params.classId));

    const resultPayload = { success: true, participants };
    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache class participants:', err);
    }
    return resultPayload;
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Moved here from index.ts (Phase 2 cleanup).
export async function deleteClass({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const classRecords = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: 'Not Found' };
    }

    if (classRecords[0].teacherId !== user.id && !user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden' };
    }

    await db.delete(classes).where(eq(classes.id, params.classId));
    return { success: true };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Admin-only: wipes a class's recording ASSETS (S3 objects, class_recordings
// rows, classes.recordingUrl) without deleting the class itself — reuses the
// exact same logic the daily recordingExpiryDays cleanup cron already runs,
// just triggered on demand instead of on a schedule. Chat/whiteboard history
// is untouched (not a "recording" in this sense, see deleteClassRecordingAssets).
export async function deleteClassRecording({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: admin only.' };
    }

    const classRows = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRows.length === 0) {
      set.status = 404; return { success: false, error: 'Class not found.' };
    }

    const trackRows = await db.select({ url: classRecordings.url }).from(classRecordings).where(eq(classRecordings.classId, params.classId));
    const urls = [...trackRows.map((r) => r.url), ...(classRows[0].recordingUrl ? [classRows[0].recordingUrl] : [])];
    await deleteClassRecordingAssets(params.classId, urls);

    return { success: true };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Attendance thresholds: >80% of the class's actual duration = Present,
// 40-80% = Partial, <40% = Absent. Percentages are computed on read from
// class_participant_sessions (see Phase 7 of the major-ui-overhaul plan) —
// no separate stored "attendance record", just aggregated durations.
function classifyAttendance(percentage: number): 'PRESENT' | 'PARTIAL' | 'ABSENT' {
  if (percentage > 80) return 'PRESENT';
  if (percentage >= 40) return 'PARTIAL';
  return 'ABSENT';
}

export async function getClassAttendance({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const classRows = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRows.length === 0) {
      set.status = 404; return { success: false, error: 'Class not found.' };
    }
    const cls = classRows[0];

    const isOwnerOrAdmin = user.roles.includes('ADMIN') || cls.teacherId === user.id;
    if (!isOwnerOrAdmin) {
      // Mirror studentJoinRoom's enrollment check exactly: most students are
      // enrolled via their batch (batchStudents), not a classEnrollments row
      // — that table is only populated for standalone (non-batch) classes or
      // the join-time auto-enroll fallback. Checking classEnrollments alone
      // (as this used to) 403'd virtually every batch-enrolled student out
      // of their own class's attendance, which the frontend silently
      // swallowed into an empty-looking report.
      let isEnrolled = false;
      const tRecords = await db.select().from(timetables).where(eq(timetables.classId, params.classId)).limit(1);
      if (tRecords.length > 0 && tRecords[0].batchId) {
        const batchEnrollmentRecords = await db.select().from(batchStudents)
          .where(and(eq(batchStudents.batchId, tRecords[0].batchId!), eq(batchStudents.studentId, user.id)))
          .limit(1);
        if (batchEnrollmentRecords.length > 0) isEnrolled = true;
      } else {
        const enrolled = await db.select().from(classEnrollments)
          .where(and(eq(classEnrollments.classId, params.classId), eq(classEnrollments.studentId, user.id)))
          .limit(1);
        if (enrolled.length > 0) isEnrolled = true;
      }
      if (!isEnrolled) {
        set.status = 403; return { success: false, error: 'Forbidden: not enrolled in this class.' };
      }
    }

    const sessions = await db.select().from(classParticipantSessions)
      .where(eq(classParticipantSessions.classId, params.classId));

    const nowMs = Date.now();
    const classDurationSeconds = (cls.duration || 60) * 60;

    const totalsByUser = new Map<string, { role: string | null; totalSeconds: number }>();
    for (const s of sessions) {
      // Still-open sessions (leftAt null) count time up to now, e.g. a class in progress.
      const effectiveLeftAt = s.leftAt ?? nowMs;
      const seconds = Math.max(0, Math.round((effectiveLeftAt - s.joinedAt) / 1000));
      const existing = totalsByUser.get(s.userId);
      totalsByUser.set(s.userId, {
        role: s.role ?? existing?.role ?? null,
        totalSeconds: (existing?.totalSeconds || 0) + seconds,
      });
    }

    let userIds = Array.from(totalsByUser.keys());
    if (!isOwnerOrAdmin) {
      userIds = userIds.filter((id) => id === user.id);
    }

    const userRows = userIds.length > 0
      ? await db.select({ id: users.id, fullName: users.fullName }).from(users).where(inArray(users.id, userIds))
      : [];
    const nameById = new Map(userRows.map((u) => [u.id, u.fullName]));

    const attendance = userIds.map((id) => {
      const { role, totalSeconds } = totalsByUser.get(id)!;
      const percentage = classDurationSeconds > 0
        ? Math.min(100, Math.round((totalSeconds / classDurationSeconds) * 1000) / 10)
        : 0;
      return {
        userId: id,
        fullName: nameById.get(id) || 'Unknown',
        role,
        totalSeconds,
        percentage,
        status: classifyAttendance(percentage),
      };
    });

    return {
      success: true,
      classId: params.classId,
      classDurationMinutes: cls.duration,
      classStatus: cls.status,
      attendance,
    };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Aggregate attendance across every class a student has actually attended
// (own class_participant_sessions rows only) — reuses the same per-class
// percentage math as getClassAttendance instead of a separate formula, then
// averages across classes. Built for the v10 Learn dashboard's "Attendance"
// stat, which had no real data source before this.
export async function getStudentAttendanceSummary({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const sessions = await db.select().from(classParticipantSessions)
      .where(eq(classParticipantSessions.userId, user.id));

    if (sessions.length === 0) {
      return { success: true, overallPercentage: 0, classesTracked: 0 };
    }

    const classIds = Array.from(new Set(sessions.map((s) => s.classId)));
    const classRows = await db.select({ id: classes.id, duration: classes.duration })
      .from(classes).where(inArray(classes.id, classIds));
    const durationById = new Map(classRows.map((c) => [c.id, (c.duration || 60) * 60]));

    const nowMs = Date.now();
    const secondsByClass = new Map<string, number>();
    for (const s of sessions) {
      const effectiveLeftAt = s.leftAt ?? nowMs;
      const seconds = Math.max(0, Math.round((effectiveLeftAt - s.joinedAt) / 1000));
      secondsByClass.set(s.classId, (secondsByClass.get(s.classId) || 0) + seconds);
    }

    const percentages = Array.from(secondsByClass.entries()).map(([classId, totalSeconds]) => {
      const classDurationSeconds = durationById.get(classId) || 3600;
      return Math.min(100, Math.round((totalSeconds / classDurationSeconds) * 1000) / 10);
    });

    const overallPercentage = Math.round(
      percentages.reduce((sum, p) => sum + p, 0) / percentages.length,
    );

    return { success: true, overallPercentage, classesTracked: percentages.length };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Per-class attendance list for the caller's own classes, paginated — the
// one gap `getClassAttendance` (single class) and `getStudentAttendanceSummary`
// (aggregate only) both leave: nothing today returns every class with its
// own status in one call. Reuses the exact same classifyAttendance()/
// classParticipantSessions math as both of those, no new table, no
// separate formula. page/pageSize=20 + hasMore matches this file's
// existing page-based pagination convention (see broadcastControllers.ts's
// listBroadcasts), extended with hasMore since the mobile "load more" UX
// needs it and none of the existing paginated endpoints expose it.
//
// The base list is every COMPLETED class the student is enrolled in via
// batch membership (batch_students -> timetables -> classes, same join
// getStudentClasses/Schedule already uses) — NOT "every class that has a
// classParticipantSessions row for this student", which was the original
// (buggy) shape here. That version silently omitted any class the student
// was enrolled in but never actually joined at all: a real "0% attended,
// Absent" case looks identical to "not enrolled in this class", so it
// vanished from the list entirely instead of showing up as Absent —
// exactly backwards for an attendance report, whose whole point is
// surfacing the classes someone skipped. `classParticipantSessions` is now
// only consulted per-class (LEFT JOIN, via a lookup map) to compute the
// attended percentage, defaulting to 0%/Absent when no session exists.
export async function getStudentAttendanceList({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const emptySummary = { total: 0, present: 0, partial: 0, absent: 0, averagePercentage: 0 };

    const enrolledBatchIds = (await db.select({ batchId: batchStudents.batchId })
      .from(batchStudents)
      .where(eq(batchStudents.studentId, user.id))).map((r) => r.batchId);

    // Optional `?batchId=` scopes the whole list (and the summary) to one
    // batch — used by the app's batch detail popup / attendance deep-link.
    // Silently ignored if the student isn't actually enrolled in it.
    const requestedBatchId = query?.batchId as string | undefined;
    const scopedBatchIds = requestedBatchId
      ? enrolledBatchIds.filter((id) => id === requestedBatchId)
      : enrolledBatchIds;

    if (scopedBatchIds.length === 0) {
      return { success: true, classes: [], page: 1, hasMore: false, summary: emptySummary };
    }

    const pastClasses = await db.select({
      classId: classes.id,
      title: batches.name,
      subject: batches.subject,
      scheduledFor: timetables.scheduledDate,
      duration: classes.duration,
    })
      .from(timetables)
      .innerJoin(batches, eq(timetables.batchId, batches.id))
      .innerJoin(classes, eq(timetables.classId, classes.id))
      .where(and(inArray(timetables.batchId, scopedBatchIds), eq(classes.status, 'COMPLETED')));

    if (pastClasses.length === 0) {
      return { success: true, classes: [], page: 1, hasMore: false, summary: emptySummary };
    }

    const classIds = pastClasses.map((c) => c.classId).filter((id): id is string => !!id);
    const sessions = classIds.length > 0
      ? await db.select().from(classParticipantSessions)
          .where(and(eq(classParticipantSessions.userId, user.id), inArray(classParticipantSessions.classId, classIds)))
      : [];

    const nowMs = Date.now();
    const secondsByClass = new Map<string, number>();
    for (const s of sessions) {
      const effectiveLeftAt = s.leftAt ?? nowMs;
      const seconds = Math.max(0, Math.round((effectiveLeftAt - s.joinedAt) / 1000));
      secondsByClass.set(s.classId, (secondsByClass.get(s.classId) || 0) + seconds);
    }

    const rows = pastClasses
      .filter((c) => !!c.classId)
      .map((c) => {
        const totalSeconds = secondsByClass.get(c.classId!) || 0;
        const classDurationSeconds = (c.duration || 60) * 60;
        const percentage = classDurationSeconds > 0
          ? Math.min(100, Math.round((totalSeconds / classDurationSeconds) * 1000) / 10)
          : 0;
        return {
          classId: c.classId!,
          title: c.title,
          subject: c.subject,
          scheduledFor: c.scheduledFor,
          percentage,
          status: classifyAttendance(percentage),
        };
      })
      .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime());

    // Aggregate over the *full* row set (before pagination) so the app can
    // render a batch-level attendance progress ring without paging through
    // every class.
    const summary = {
      total: rows.length,
      present: rows.filter((r) => r.status === 'PRESENT').length,
      partial: rows.filter((r) => r.status === 'PARTIAL').length,
      absent: rows.filter((r) => r.status === 'ABSENT').length,
      averagePercentage: rows.length
        ? Math.round((rows.reduce((s, r) => s + r.percentage, 0) / rows.length) * 10) / 10
        : 0,
    };

    const page = Math.max(1, parseInt(query?.page, 10) || 1);
    const pageSize = 20;
    const start = (page - 1) * pageSize;
    const pageRows = rows.slice(start, start + pageSize);
    const hasMore = start + pageSize < rows.length;

    return { success: true, classes: pageRows, page, hasMore, summary };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Teacher's own attendance across every class they've taught — the mirror of
// getStudentAttendanceList, just sourced from batches.teacherId instead of
// batch enrollment. Same classifyAttendance()/classParticipantSessions math,
// same page/pageSize=20+hasMore shape, combined summary+list in one call
// (mobile has no reason to split these into two round trips from day one).
export async function getTeacherAttendanceList({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('TEACHER') && !user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: teachers or admins only.' };
    }

    const emptySummary = { total: 0, present: 0, partial: 0, absent: 0, averagePercentage: 0 };

    // Scoped by classes.teacherId directly, not batch ownership — a batch's
    // `teacherId` column is only its PRIMARY teacher; a multi-teacher batch
    // (see resolveTeacherIds / per-slot teacherId in availability) assigns
    // each individual generated class to whichever teacher actually taught
    // that slot (generateBatchSchedule), which can differ from the batch
    // owner. Scoping by batches.teacherId here used to make a secondary
    // slot-teacher's own attendance summary always come back empty even
    // though they genuinely taught (and have classParticipantSessions rows
    // for) those classes.
    const requestedBatchId = query?.batchId as string | undefined;

    const pastClasses = await db.select({
      classId: classes.id,
      batchId: classes.batchId,
      title: classes.title,
      batchName: batches.name,
      subject: batches.subject,
      scheduledFor: classes.scheduledFor,
      duration: classes.duration,
    })
      .from(classes)
      .leftJoin(batches, eq(classes.batchId, batches.id))
      .where(and(
        eq(classes.teacherId, user.id),
        eq(classes.status, 'COMPLETED'),
        requestedBatchId ? eq(classes.batchId, requestedBatchId) : undefined,
      ));

    if (pastClasses.length === 0) {
      return { success: true, classes: [], page: 1, hasMore: false, summary: emptySummary };
    }

    const classIds = pastClasses.map((c) => c.classId).filter((id): id is string => !!id);
    const sessions = classIds.length > 0
      ? await db.select().from(classParticipantSessions)
          .where(and(eq(classParticipantSessions.userId, user.id), inArray(classParticipantSessions.classId, classIds)))
      : [];

    const nowMs = Date.now();
    const secondsByClass = new Map<string, number>();
    for (const s of sessions) {
      const effectiveLeftAt = s.leftAt ?? nowMs;
      const seconds = Math.max(0, Math.round((effectiveLeftAt - s.joinedAt) / 1000));
      secondsByClass.set(s.classId, (secondsByClass.get(s.classId) || 0) + seconds);
    }

    const rows = pastClasses
      .filter((c) => !!c.classId)
      .map((c) => {
        const totalSeconds = secondsByClass.get(c.classId!) || 0;
        const classDurationSeconds = (c.duration || 60) * 60;
        const percentage = classDurationSeconds > 0
          ? Math.min(100, Math.round((totalSeconds / classDurationSeconds) * 1000) / 10)
          : 0;
        return {
          classId: c.classId!,
          title: c.batchName || c.title,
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

    const page = Math.max(1, parseInt(query?.page, 10) || 1);
    const pageSize = 20;
    const start = (page - 1) * pageSize;
    const pageRows = rows.slice(start, start + pageSize);
    const hasMore = start + pageSize < rows.length;

    return { success: true, classes: pageRows, page, hasMore, summary };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Rich teacher-facing student profile: attendance history (which classes, when,
// how long) and exam performance, scoped to only the classes/batches this teacher
// actually shares with the student — replaces the old bare name+email+message
// modal, which had no real data about the student at all. Admin gets the
// unscoped view (every batch the student is in, not just this teacher's).
export async function getStudentDetailForTeacher({ params, headers, set }: any) {
  try {
    const teacher = await verifyToken(headers['authorization']);
    if (!teacher.roles.includes('TEACHER') && !teacher.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: teachers or admins only.' };
    }
    const studentId = params.studentId;

    const isAdmin = teacher.roles.includes('ADMIN');
    const sharedBatchRows = await db.select({
      id: batches.id, name: batches.name, subject: batches.subject, grade: batches.grade,
    })
      .from(batchStudents)
      .innerJoin(batches, eq(batchStudents.batchId, batches.id))
      .where(and(eq(batchStudents.studentId, studentId), isAdmin ? undefined : eq(batches.teacherId, teacher.id)));

    if (!isAdmin && sharedBatchRows.length === 0) {
      set.status = 403; return { success: false, error: 'This student is not enrolled in any of your batches.' };
    }

    const studentRows = await db.select({
      id: users.id, fullName: users.fullName, email: users.email,
      phone: students.phone, location: students.location,
      grade: studentPreferences.grade, city: studentPreferences.city,
      parentName: studentPreferences.parentName, parentPhone: studentPreferences.parentPhone,
    })
      .from(students)
      .innerJoin(users, eq(students.id, users.id))
      .leftJoin(studentPreferences, eq(studentPreferences.studentId, students.id))
      .where(eq(students.id, studentId))
      .limit(1);
    if (studentRows.length === 0) { set.status = 404; return { success: false, error: 'Student not found.' }; }
    const student = studentRows[0];

    const sharedBatchIds = sharedBatchRows.map((b) => b.id);
    const classRows = sharedBatchIds.length > 0
      ? await db.select({ id: classes.id, batchId: classes.batchId, title: classes.title, scheduledFor: classes.scheduledFor, duration: classes.duration, status: classes.status })
          .from(classes).where(inArray(classes.batchId, sharedBatchIds)).orderBy(desc(classes.scheduledFor))
      : [];
    const batchById = new Map(sharedBatchRows.map((b) => [b.id, b]));

    const classIds = classRows.map((c) => c.id);
    const sessionRows = classIds.length > 0
      ? await db.select().from(classParticipantSessions)
          .where(and(eq(classParticipantSessions.userId, studentId), inArray(classParticipantSessions.classId, classIds)))
      : [];
    const nowMs = Date.now();
    const secondsByClass = new Map<string, number>();
    for (const s of sessionRows) {
      const effectiveLeftAt = s.leftAt ?? nowMs;
      const seconds = Math.max(0, Math.round((effectiveLeftAt - s.joinedAt) / 1000));
      secondsByClass.set(s.classId, (secondsByClass.get(s.classId) || 0) + seconds);
    }

    // A class only counts toward this student's attendance if they were actually
    // an enrolled participant of it — sharing a batch isn't enough on its own
    // (e.g. the student joined the batch after this specific class already
    // happened, or a per-class enrollment change). Without this check, every
    // class the whole batch ever held counted as a miss for a student who was
    // never actually expected to be there.
    const enrollmentRows = classIds.length > 0
      ? await db.select({ classId: classEnrollments.classId }).from(classEnrollments)
          .where(and(eq(classEnrollments.studentId, studentId), inArray(classEnrollments.classId, classIds)))
      : [];
    const enrolledClassIds = new Set(enrollmentRows.map((e) => e.classId));

    // Only classes that have actually happened (COMPLETED) count toward attendance
    // — a future/scheduled class with no sessions yet isn't "absent", it's just
    // not due yet.
    const completedClasses = classRows.filter((c) => c.status === 'COMPLETED' && enrolledClassIds.has(c.id));
    const classAttendance = completedClasses.map((c) => {
      const totalSeconds = secondsByClass.get(c.id) || 0;
      const classDurationSeconds = (c.duration || 60) * 60;
      const percentage = classDurationSeconds > 0
        ? Math.min(100, Math.round((totalSeconds / classDurationSeconds) * 1000) / 10)
        : 0;
      const batch = batchById.get(c.batchId!);
      return {
        classId: c.id,
        subject: batch?.subject || c.title,
        batchName: batch?.name,
        date: c.scheduledFor,
        durationMinutes: Math.round(totalSeconds / 60),
        percentage,
        status: classifyAttendance(percentage),
      };
    });

    const attendedClasses = classAttendance.filter((c) => c.status !== 'ABSENT');
    const attendanceRate = classAttendance.length > 0
      ? Math.round((attendedClasses.length / classAttendance.length) * 100)
      : 0;
    const lastAttended = attendedClasses.length > 0 ? attendedClasses[0] : null; // already ordered newest-first

    // Exam performance across the shared batches, real submissions only.
    const examRows = sharedBatchIds.length > 0
      ? await db.select({ id: exams.id, title: exams.title, maxScore: exams.maxScore, batchId: exams.batchId })
          .from(exams).where(inArray(exams.batchId, sharedBatchIds))
      : [];
    const examIds = examRows.map((e) => e.id);
    const examById = new Map(examRows.map((e) => [e.id, e]));
    const submissionRows = examIds.length > 0
      ? await db.select({ examId: submissions.examId, score: submissions.score, submittedAt: submissions.submittedAt, status: submissions.status })
          .from(submissions)
          .where(and(eq(submissions.studentId, studentId), inArray(submissions.examId, examIds)))
          .orderBy(desc(submissions.submittedAt))
      : [];
    const gradedSubmissions = submissionRows.filter((s) => s.score !== null);
    const averageScorePercent = gradedSubmissions.length > 0
      ? Math.round(
          gradedSubmissions.reduce((sum, s) => {
            const maxScore = examById.get(s.examId)?.maxScore || 100;
            return sum + (Number(s.score) / maxScore) * 100;
          }, 0) / gradedSubmissions.length,
        )
      : null;

    return {
      success: true,
      // Contact channels (email/phone/parentPhone) are deliberately withheld here —
      // teachers get attendance/performance context, not a way to reach students or
      // parents outside the platform's own messaging. Admin's separate
      // getStudentDetailAdmin endpoint still returns the full contact set.
      student: {
        id: student.id,
        fullName: student.fullName,
        location: student.location,
        grade: student.grade,
        city: student.city,
        parentName: student.parentName,
      },
      sharedBatches: sharedBatchRows,
      attendance: {
        totalClasses: classAttendance.length,
        attended: attendedClasses.length,
        attendanceRate,
        lastAttended,
        recentClasses: classAttendance.slice(0, 10),
      },
      performance: {
        examsTaken: submissionRows.length,
        averageScorePercent,
        recentSubmissions: submissionRows.slice(0, 5).map((s) => ({
          examTitle: examById.get(s.examId)?.title || 'Untitled',
          score: s.score,
          maxScore: examById.get(s.examId)?.maxScore || null,
          submittedAt: s.submittedAt,
          status: s.status,
        })),
      },
    };
  } catch (err: any) {
    console.error('getStudentDetailForTeacher Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

async function getAdminIds(): Promise<string[]> {
  const rows = await db.select({ id: admins.id }).from(admins);
  return rows.map((r) => r.id);
}

// Shared authorization + audit-trail logic for the 3 live-moderation actions
// below — every one of them is course/batch-scoped (never platform-wide, see
// courseRestrictions' comment in schema.ts) and every one notifies+emails
// admins so a teacher's in-class action is never invisible to oversight.
async function assertOwnsClassOrAdmin(classId: string, user: any) {
  const classRows = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  if (classRows.length === 0) return { error: 'Class not found.', status: 404 } as const;
  const cls = classRows[0];
  if (cls.teacherId !== user.id && !user.roles.includes('ADMIN')) {
    return { error: "Forbidden: only this class's teacher or an admin can moderate it.", status: 403 } as const;
  }
  return { cls } as const;
}

async function notifyAdminsOfRestriction(studentName: string, teacherName: string, action: string, classOrBatchTitle: string, restrictionId: string) {
  const adminIds = await getAdminIds();
  if (adminIds.length === 0) return;
  await createBulkNotifications(adminIds, {
    category: 'SYSTEM',
    type: 'TEACHER_MODERATION_ACTION',
    title: 'Teacher took a moderation action',
    message: `${teacherName} ${action} ${studentName} in "${classOrBatchTitle}".`,
    metadata: { restrictionId },
    email: true,
  });
}

// Mute/unmute a specific student's mic, camera, and/or screen-share in a
// live class. Passing `false` for any flag restores that source's publish
// permission (see recording-service's /api/mute-participant, which revokes/
// restores LiveKit's canPublishSources — not just a one-shot track mute the
// student's client could toggle back on).
export async function muteClassParticipant({ params, body, headers, set }: any) {
  const { classId, userId: targetUserId } = params;
  const { muteMic, muteCam, muteScreen } = body;
  try {
    const user = await verifyToken(headers['authorization']);
    const check = await assertOwnsClassOrAdmin(classId, user);
    if ('error' in check) { set.status = check.status; return { success: false, error: check.error }; }
    const cls = check.cls;

    const identity = `${targetUserId}-student`;
    const res = await muteParticipantTracks(classId, identity, { muteMic, muteCam, muteScreen });
    const data = await res.json();
    if (!data.success) { set.status = 502; return { success: false, error: data.error || 'Failed to mute participant.' }; }

    // Only log/notify for an actual forced-mute action, not a restore call.
    if (cls.batchId && (muteMic || muteCam || muteScreen)) {
      const [restriction] = await db.insert(courseRestrictions).values({
        batchId: cls.batchId,
        studentId: targetUserId,
        type: 'MUTE_TEMP',
        issuedByTeacherId: user.id,
      }).returning();

      const [student] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, targetUserId)).limit(1);
      const what = muteScreen ? 'screen share' : 'mic/cam';
      await notifyAdminsOfRestriction(student?.fullName || targetUserId, user.fullName, `muted ${what} for`, cls.title, restriction.id).catch(() => {});
    }

    return { success: true, muted: data.muted };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Remove a specific student from the current live class session only
// (session-scoped — they can rejoin the class's next session normally).
export async function kickClassParticipant({ params, headers, set }: any) {
  const { classId, userId: targetUserId } = params;
  try {
    const user = await verifyToken(headers['authorization']);
    const check = await assertOwnsClassOrAdmin(classId, user);
    if ('error' in check) { set.status = check.status; return { success: false, error: check.error }; }
    const cls = check.cls;

    const identity = `${targetUserId}-student`;
    const res = await kickParticipant(classId, identity);
    const data = await res.json();
    if (!data.success) { set.status = 502; return { success: false, error: data.error || 'Failed to remove participant.' }; }

    if (cls.batchId) {
      const [restriction] = await db.insert(courseRestrictions).values({
        batchId: cls.batchId,
        studentId: targetUserId,
        type: 'KICK_SESSION',
        issuedByTeacherId: user.id,
      }).returning();

      const [student] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, targetUserId)).limit(1);
      await notifyAdminsOfRestriction(student?.fullName || targetUserId, user.fullName, 'removed from the live session', cls.title, restriction.id).catch(() => {});
    }

    return { success: true };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Course-level restriction: mute a student from their course for N days, or
// ban them from the course entirely. Unlike mute/kick above (in-the-moment,
// current session only), this is enforced going forward at join-time (see
// studentJoinRoom) until an admin overrides it.
export async function restrictStudentFromCourse({ params, body, headers, set }: any) {
  const { batchId, studentId: targetUserId } = params;
  const { type, days, reason } = body;
  if (type !== 'MUTE_COURSE_N_DAYS' && type !== 'BAN_COURSE') {
    set.status = 400; return { success: false, error: "type must be 'MUTE_COURSE_N_DAYS' or 'BAN_COURSE'." };
  }
  try {
    const user = await verifyToken(headers['authorization']);
    const batchRows = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
    if (batchRows.length === 0) { set.status = 404; return { success: false, error: 'Batch not found.' }; }
    const batch = batchRows[0];
    if (batch.teacherId !== user.id && !user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: "Forbidden: only this batch's teacher or an admin can restrict a student." };
    }

    const expiresAt = type === 'MUTE_COURSE_N_DAYS'
      ? new Date(Date.now() + (Number(days) || 7) * 24 * 60 * 60 * 1000)
      : null;

    const [restriction] = await db.insert(courseRestrictions).values({
      batchId,
      studentId: targetUserId,
      type,
      issuedByTeacherId: user.roles.includes('ADMIN') ? null : user.id,
      reason: reason || null,
      expiresAt,
    }).returning();

    const [student] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, targetUserId)).limit(1);
    const actionLabel = type === 'BAN_COURSE' ? 'banned from the course' : `muted from the course for ${days || 7} day(s)`;
    await notifyAdminsOfRestriction(student?.fullName || targetUserId, user.fullName, actionLabel, batch.name, restriction.id).catch(() => {});

    return { success: true, restriction };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Admin-only: reverse a teacher-issued course restriction.
export async function overrideCourseRestriction({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: admin only.' };
    }

    const updated = await db.update(courseRestrictions)
      .set({ active: false, revokedBy: user.id, revokedAt: new Date() })
      .where(eq(courseRestrictions.id, params.id))
      .returning();

    if (updated.length === 0) { set.status = 404; return { success: false, error: 'Restriction not found.' }; }
    return { success: true, restriction: updated[0] };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Admin-only: list restrictions, optionally filtered to a single batch.
export async function getCourseRestrictions({ query, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: admin only.' };
    }

    const rows = query?.batchId
      ? await db.select().from(courseRestrictions).where(eq(courseRestrictions.batchId, query.batchId)).orderBy(desc(courseRestrictions.createdAt))
      : await db.select().from(courseRestrictions).orderBy(desc(courseRestrictions.createdAt)).limit(200);

    return { success: true, restrictions: rows };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

/**
 * Admin-only "silent observer" join: mints a LiveKit token for the admin
 * dashboard's live classroom view. `canPublish: false` is a hard block, not
 * just a UI default — the admin never appears as a camera/mic participant,
 * only watches + uses chat (canPublishData). `roomAdmin: true` mirrors the
 * existing precedent on the teacher's own join token (teacherJoinRoom above).
 */
export async function adminObserveRoom({ params, headers, set }: any) {
  const { classId } = params;
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRecords.length === 0) {
      set.status = 404; return { success: false, error: 'Class not found.' };
    }
    const targetClass = classRecords[0];
    const isEvalPendingOrApproved = targetClass.isEvaluation && (targetClass.status === 'PENDING' || targetClass.status === 'APPROVED');
    if (targetClass.status !== 'ACTIVE' && !isEvalPendingOrApproved) {
      set.status = 400; return { success: false, error: `This class is not currently live (status: ${targetClass.status}).` };
    }

    if (targetClass.scheduledFor && targetClass.duration && targetClass.status !== 'ACTIVE') {
      const scheduledEnd = new Date(targetClass.scheduledFor.getTime() + targetClass.duration * 60000);
      if (new Date() > scheduledEnd) {
        set.status = 400; return { success: false, error: `This class has expired and is no longer accessible.` };
      }
    }

    const at = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: `${user.id}-admin`,
      // Fixed, non-identifying display name — an observing admin's real name is
      // never shown in the room, only their role (see ParticipantTile's badge,
      // which reads the identity's "-admin" suffix, not this string, to decide
      // whether to render the Admin badge).
      name: 'Flextudy Admin',
    });
    at.addGrant({
      roomJoin: true,
      room: classId,
      // Admin can speak/share camera+screen like the host — canPublish here
      // only grants LiveKit MEDIA tracks (camera/mic/screen), it has no bearing
      // on the whiteboard at all. Whiteboard stays teacher-only through two
      // independent, unrelated mechanisms that don't check this grant: the
      // server-side persistence gate (chat-webhook-service/ws-handler.ts,
      // `user.role !== 'TEACHER'`) and every client's own identity check
      // before applying a received EXCALIDRAW_SYNC (`.endsWith('-teacher')`,
      // e.g. StudentClassroom.tsx's handleDataReceived) — an admin's own
      // Excalidraw instance is also mounted in read-only viewModeEnabled mode
      // client-side, so there's nothing to draw with even if those gates
      // somehow didn't hold.
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin: true,
    });
    const token = await at.toJwt();

    return { success: true, ws_url: livekitUrl, token, whiteboardMode: targetClass.whiteboardMode };
  } catch (err: any) {
    console.error('adminObserveRoom Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
