import { db } from '../../shared/db';
import { studentPreferences, studentSubjectSlots, studentRequests, users, students, teachers, parents, parentStudentLink, batches, batchStudents, admins, timetables, classes, bundles, payments, batchChangeRequests, promoCodes, checkoutSessions, classParticipantSessions, classRecordings } from '../../shared/schema';
import { eq, and, count, inArray, desc, isNotNull, isNull, gte, gt, sql as sqlOp } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { createNotification, createBulkNotifications, notifyStudentAndParents } from '../../shared/notificationHelper';
import {
  newTutoringRequest, newBundlePurchase, studentSlotAdded, batchAssignedToTeacher,
  batchAssignedToStudent, newBatchCreatedForTeacher, batchUpdatedForStudent,
  batchUpdatedForTeacher, classUpdated, batchChangeRequested, batchChangeReviewed,
} from '../../shared/email/templates/preferenceNotifications';
import { invalidateCachePattern } from '../../shared/redis';
import { serializeBundle, requireAdmin, applyBundleDiscount, buildFlexValueRecommendations } from './bundleControllers';
import { getRecommendationSettings } from './recommendationSettingsControllers';
import { createOrder, verifyOrderPaymentSignature } from './razorpay';
import { filterRealPayments } from './paymentControllers';
import { signAvatarUrls } from '../../shared/storageUrl';
import { deleteClassRecordingAssets } from './cron/recordingCleanupJob';

export const SIZE_TO_MAX_STUDENTS: Record<string, number> = { solo: 1, duo: 2, squad: 4 };

// A malformed/legacy value in one JSON text column (e.g. subjectsTaught saved
// before this shape existed) shouldn't 500 an entire detail endpoint and make
// every other real field on the response disappear with it.
function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Helper: get all admin IDs for notifications
export async function getAdminIds(): Promise<string[]> {
  const rows = await db.select({ id: admins.id }).from(admins);
  return rows.map(r => r.id);
}

// Per-student, not a platform-wide env var — an admin can grant one specific
// student another shot without touching everyone else's limit. students.demoTrialLimit
// defaults to 5 at the schema level, so this only falls back to 5 itself if the
// student row is somehow missing (shouldn't happen for a real STUDENT account).
async function getDemoTrialLimit(studentId: string): Promise<number> {
  const rows = await db.select({ demoTrialLimit: students.demoTrialLimit })
    .from(students).where(eq(students.id, studentId)).limit(1);
  return rows[0]?.demoTrialLimit ?? 5;
}

// A "trial used" is a demo the student actually ATTENDED (a demo batch —
// bundleId null — with at least one COMPLETED class), not merely requested.
// Counting raw studentRequests rows over-penalized students: every "Request
// Demo" click inserts a new row regardless of outcome (no_match, duplicate
// resubmission, or a request admin never got to), so a student who asked for
// a demo twice but attended once could already read as "trial used" before
// ever joining a class. This counts distinct attended demo batches instead.
async function countDemoTrialsUsed(studentId: string): Promise<number> {
  const rows = await db.select({
    batchId: batches.id,
    classStatus: classes.status,
    scheduledFor: classes.scheduledFor,
    duration: classes.duration,
    attendedSessionId: classParticipantSessions.id,
  })
    .from(batchStudents)
    .innerJoin(batches, eq(batches.id, batchStudents.batchId))
    .leftJoin(classes, eq(classes.batchId, batches.id))
    .leftJoin(classParticipantSessions, and(
      eq(classParticipantSessions.classId, classes.id),
      eq(classParticipantSessions.userId, studentId),
    ))
    .where(and(eq(batchStudents.studentId, studentId), isNull(batches.bundleId)));

  const now = Date.now();
  const attendedDemoBatches = new Set<string>();
  for (const r of rows) {
    // A COMPLETED class always counts. But classes.status only flips to COMPLETED
    // via the teacher's End-Class button or the LiveKit room_finished webhook —
    // both can lag (or never fire if the webhook is missed), during which a student
    // who just sat through their demo read as 0 trials used and was never locked to
    // the purchase page. So also count a demo the student verifiably ATTENDED
    // (class_participant_sessions row) once its scheduled window is over, regardless
    // of whether the status flip has landed yet.
    if (r.classStatus === 'COMPLETED') {
      attendedDemoBatches.add(r.batchId);
      continue;
    }
    if (r.attendedSessionId && r.scheduledFor) {
      const endMs = new Date(r.scheduledFor).getTime() + (r.duration || 60) * 60000;
      if (endMs < now) attendedDemoBatches.add(r.batchId);
    }
  }
  return attendedDemoBatches.size;
}

// ──────────────────────────────────────────────────────────────────────────────
// Time overlap detection
// ──────────────────────────────────────────────────────────────────────────────

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Check if new availability overlaps with any existing slots' availability.
 * Returns the first conflict description or null if no overlap.
 */
function findTimeOverlap(
  newAvail: Record<string, any>,
  existingSlots: { availability: string; subject: string; id: string }[],
  excludeSlotId?: string
): string | null {
  for (const existing of existingSlots) {
    if (excludeSlotId && existing.id === excludeSlotId) continue;
    const existAvail = JSON.parse(existing.availability || '{}');

    for (const [day, newVal] of Object.entries(newAvail)) {
      if (!newVal.enabled) continue;
      const exVal = existAvail[day];
      if (!exVal || !exVal.enabled) continue;

      const newSlots = newVal.slots || (newVal.from && newVal.to ? [newVal] : []);
      const exSlots = exVal.slots || (exVal.from && exVal.to ? [exVal] : []);

      for (const nSlot of newSlots) {
        for (const eSlot of exSlots) {
          const newFrom = timeToMinutes(nSlot.from);
          const newTo = timeToMinutes(nSlot.to);
          const exFrom = timeToMinutes(eSlot.from);
          const exTo = timeToMinutes(eSlot.to);

          if (newFrom < exTo && newTo > exFrom) {
            return `${day} ${nSlot.from}-${nSlot.to} overlaps with existing "${existing.subject}" slot (${eSlot.from}-${eSlot.to})`;
          }
        }
      }
    }
  }
  return null;
}

// ──────────────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────────────

function serializeSubjectSlot(s: any) {
  return {
    id: s.id,
    subject: s.subject,
    grade: s.grade,
    availability: JSON.parse(s.availability || '{}'),
    pricePerHour: s.pricePerHour,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

function serializeStudentRequest(r: any) {
  return {
    id: r.id,
    studentId: r.studentId,
    preferenceId: r.preferenceId,
    status: r.status,
    requestType: r.requestType,
    grade: r.grade,
    boardPreferred: r.boardPreferred,
    subjects: JSON.parse(r.subjects || '[]'),
    demoTimeSlot: r.demoTimeSlot,
    notes: r.notes || '',
    assignedBatchId: r.assignedBatchId,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function serializeBatch(b: any, studentCount?: number) {
  return {
    id: b.id,
    teacherId: b.teacherId,
    bundleId: b.bundleId,
    isDemo: !b.bundleId,
    subject: b.subject,
    grade: b.grade,
    name: b.name,
    description: b.description || null,
    availability: JSON.parse(b.availability || '{}'),
    monthlyPrice: b.monthlyPrice,
    maxStudents: b.maxStudents,
    startDate: b.startDate,
    endDate: b.endDate,
    approved: b.approved,
    studentCount: studentCount ?? 0,
    isDeleted: b.isDeleted,
    deletedAt: b.deletedAt,
    isRejected: b.isRejected,
    rejectedAt: b.rejectedAt,
    renewedFromBatchId: b.renewedFromBatchId,
    renewalStatus: b.renewalStatus,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
    recordingEnabled: b.recordingEnabled,
    recordingExpiryDays: b.recordingExpiryDays,
    recordingMode: b.recordingMode,
    whiteboardMode: b.whiteboardMode,
    parentsCanJoin: b.parentsCanJoin,
    studentCamEnabled: b.studentCamEnabled,
    studentMicEnabled: b.studentMicEnabled,
    studentScreenshareEnabled: b.studentScreenshareEnabled,
    teacherPaymentRate: b.teacherPaymentRate,
    isEvaluation: !!b.isEvaluation,
  };
}

// A batch is "completed" once every class it ever generated has finished — a
// class counts as finished when it was explicitly ended (status COMPLETED,
// using endedAt when recorded) or when its scheduled window (scheduledFor +
// duration) has passed. Batches with no classes yet (unapproved drafts) are
// never completed. One query per batch page.
export async function getBatchCompletionMap(batchIds: string[]): Promise<Map<string, boolean>> {
  const map = new Map<string, boolean>();
  if (batchIds.length === 0) return map;
  const rows = await db.select({
    batchId: classes.batchId,
    scheduledFor: classes.scheduledFor,
    duration: classes.duration,
    status: classes.status,
    endedAt: classes.endedAt,
  }).from(classes).where(inArray(classes.batchId, batchIds));

  const lastEnd = new Map<string, number>();
  for (const r of rows) {
    if (!r.batchId || !r.scheduledFor) continue;
    const scheduledEnd = new Date(r.scheduledFor).getTime() + (Number(r.duration) || 60) * 60000;
    const end = r.status === 'COMPLETED'
      ? (r.endedAt ? new Date(r.endedAt).getTime() : Math.min(Date.now(), scheduledEnd))
      : scheduledEnd;
    if (end > (lastEnd.get(r.batchId) ?? 0)) lastEnd.set(r.batchId, end);
  }
  const now = Date.now();
  for (const id of batchIds) {
    const e = lastEnd.get(id);
    map.set(id, e !== undefined && e <= now);
  }
  return map;
}

// ──────────────────────────────────────────────────────────────────────────────
// Student Preferences
// ──────────────────────────────────────────────────────────────────────────────

export async function getStudentPreferences({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const studentId = await resolveActingStudentId(user, query?.childId);

    const rows = await db.select().from(studentPreferences)
      .where(eq(studentPreferences.studentId, studentId)).limit(1);

    if (rows.length === 0) return { success: true, preference: null, subjectSlots: [] };

    const pref = rows[0];
    const slots = await db.select().from(studentSubjectSlots)
      .where(eq(studentSubjectSlots.preferenceId, pref.id))
      .orderBy(studentSubjectSlots.createdAt);

    return {
      success: true,
      preference: {
        id: pref.id,
        grade: pref.grade,
        boardPreferred: pref.boardPreferred,
        languagePreferred: pref.languagePreferred,
        officialName: pref.officialName,
        officialPhone: pref.officialPhone,
        gender: pref.gender,
        city: pref.city,
        parentName: pref.parentName,
        parentPhone: pref.parentPhone,
        batchSizePreference: pref.batchSizePreference,
        demoTimeSlot: pref.demoTimeSlot,
        notes: pref.notes || '',
        createdAt: pref.createdAt,
        updatedAt: pref.updatedAt,
      },
      subjectSlots: slots.map(serializeSubjectSlot),
    };
  } catch (err: any) {
    console.error('getStudentPreferences Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message.startsWith('Forbidden:')) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function upsertStudentPreferences({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const {
      grade, boardPreferred, languagePreferred, officialName, officialPhone, notes,
      gender, city, parentName, parentPhone, batchSizePreference, demoTimeSlot,
    } = body;

    if (!grade) {
      set.status = 400;
      return { success: false, error: 'grade is required.' };
    }
    if (batchSizePreference && !['solo', 'duo', 'squad'].includes(batchSizePreference)) {
      set.status = 400;
      return { success: false, error: 'batchSizePreference must be solo, duo, or squad.' };
    }

    const fields = {
      grade,
      boardPreferred: boardPreferred || null,
      languagePreferred: languagePreferred || null,
      officialName: officialName || null,
      officialPhone: officialPhone || null,
      notes: notes || null,
      gender: gender || null,
      city: city || null,
      parentName: parentName || null,
      parentPhone: parentPhone || null,
      demoTimeSlot: demoTimeSlot || null,
      ...(batchSizePreference ? { batchSizePreference } : {}),
    };

    const existing = await db.select().from(studentPreferences)
      .where(eq(studentPreferences.studentId, user.id)).limit(1);

    let pref: any;
    if (existing.length > 0) {
      const updated = await db.update(studentPreferences)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(studentPreferences.studentId, user.id))
        .returning();
      pref = updated[0];
      // Editing profile fields no longer touches studentRequests — requests are now
      // raised explicitly via POST /student/requests (Request Demo / Request Full
      // Batch), not implicitly by editing preferences.
    } else {
      const inserted = await db.insert(studentPreferences)
        .values({ studentId: user.id, ...fields })
        .returning();
      pref = inserted[0];
      // No longer auto-creates a studentRequests row here — saving a profile is not
      // the same as raising a request. Use POST /student/requests for that.
    }

    return {
      success: true,
      preference: {
        id: pref.id,
        grade: pref.grade,
        boardPreferred: pref.boardPreferred,
        languagePreferred: pref.languagePreferred,
        officialName: pref.officialName,
        officialPhone: pref.officialPhone,
        notes: pref.notes || '',
        gender: pref.gender,
        city: pref.city,
        parentName: pref.parentName,
        parentPhone: pref.parentPhone,
        batchSizePreference: pref.batchSizePreference,
        demoTimeSlot: pref.demoTimeSlot,
        createdAt: pref.createdAt,
        updatedAt: pref.updatedAt,
      }
    };
  } catch (err: any) {
    console.error('upsertStudentPreferences Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Student Requests (explicit "Request Demo" / "Request Full Batch" actions)
// ──────────────────────────────────────────────────────────────────────────────

export async function raiseStudentRequest({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const {
      requestType, officialName, gender, city, officialPhone, parentName, parentPhone,
      batchSizePreference, grade, boardPreferred, subjects, demoTimeSlot, notes,
    } = body;

    if (requestType !== 'demo' && requestType !== 'batch') {
      set.status = 400; return { success: false, error: 'requestType must be "demo" or "batch".' };
    }
    if (!grade) { set.status = 400; return { success: false, error: 'grade is required.' }; }
    if (!Array.isArray(subjects) || subjects.length === 0) {
      set.status = 400; return { success: false, error: 'At least one subject is required.' };
    }

    if (requestType === 'demo') {
      const demoTrialsUsed = await countDemoTrialsUsed(user.id);
      const demoTrialLimit = await getDemoTrialLimit(user.id);
      if (demoTrialsUsed >= demoTrialLimit) {
        set.status = 403;
        return { success: false, error: `You've used all ${demoTrialLimit} free demo trials. Choose a course to continue.` };
      }
    }

    const profileFields = {
      grade,
      boardPreferred: boardPreferred || null,
      officialName: officialName || null,
      officialPhone: officialPhone || null,
      gender: gender || null,
      city: city || null,
      parentName: parentName || null,
      parentPhone: parentPhone || null,
      batchSizePreference: batchSizePreference || 'solo',
    };

    const existing = await db.select().from(studentPreferences)
      .where(eq(studentPreferences.studentId, user.id)).limit(1);

    let pref: any;
    if (existing.length > 0) {
      const updated = await db.update(studentPreferences)
        .set({ ...profileFields, updatedAt: new Date() })
        .where(eq(studentPreferences.studentId, user.id))
        .returning();
      pref = updated[0];
    } else {
      const inserted = await db.insert(studentPreferences)
        .values({ studentId: user.id, ...profileFields })
        .returning();
      pref = inserted[0];
    }

    const [request] = await db.insert(studentRequests).values({
      studentId: user.id,
      preferenceId: pref.id,
      requestType,
      status: 'pending',
      grade,
      boardPreferred: boardPreferred || null,
      subjects: JSON.stringify(subjects),
      demoTimeSlot: demoTimeSlot || null,
      notes: notes || null,
    }).returning();

    try {
      const adminIds = await getAdminIds();
      await createBulkNotifications(adminIds, {
        category: 'ENROLLMENT',
        type: requestType === 'demo' ? 'NEW_DEMO_REQUEST' : 'NEW_BATCH_REQUEST',
        title: requestType === 'demo' ? 'New Demo Request' : 'New Full Batch Request',
        message: newTutoringRequest(user.fullName || user.email, requestType, subjects, grade),
        metadata: { studentId: user.id, requestId: request.id },
        email: true,
      });
    } catch (e) { console.warn('[Notify] Failed to notify admins:', e); }

    return { success: true, request: serializeStudentRequest(request) };
  } catch (err: any) {
    console.error('raiseStudentRequest Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function getMyStudentRequests({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select().from(studentRequests)
      .where(eq(studentRequests.studentId, user.id))
      .orderBy(desc(studentRequests.createdAt));

    const result = [];
    for (const r of rows) {
      let batch: any = null;
      let payment: any = null;
      if (r.assignedBatchId) {
        const batchRows = await db.select({
          id: batches.id,
          name: batches.name,
          startDate: batches.startDate,
          availability: batches.availability,
          monthlyPrice: batches.monthlyPrice,
        }).from(batches).where(eq(batches.id, r.assignedBatchId)).limit(1);
        if (batchRows.length > 0) {
          batch = { ...batchRows[0], availability: JSON.parse(batchRows[0].availability || '{}') };
          const paymentRows = await db.select().from(payments)
            .where(and(eq(payments.batchId, r.assignedBatchId), eq(payments.studentId, user.id)))
            .limit(1);
          if (paymentRows.length > 0) payment = paymentRows[0];
        }
      }
      result.push({ ...serializeStudentRequest(r), batch, payment });
    }

    return { success: true, requests: result };
  } catch (err: any) {
    console.error('getMyStudentRequests Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// The dashboard/purchase-page lock and the "no more demos can be booked" cap
// are two different business rules that happen to both key off demo count,
// not one — do not conflate them:
//   - demoTrialLimit (DEMO_TRIAL_LIMIT, default 5): how many demos a student
//     may ever REQUEST/BOOK in total (enforced in requestDemo below).
//   - DASHBOARD_LOCK_AFTER_DEMOS: how many demos a student must ATTEND before
//     the dashboard locks to the purchase page, provided they still have no
//     other active course. This is 1, not demoTrialLimit -- a student is
//     meant to be pushed to purchase right after their first completed demo.
const DASHBOARD_LOCK_AFTER_DEMOS = 1;

/**
 * Trial status for the demo-limit progress bar + course-selection lock. "Locked"
 * fires once the student has attended DASHBOARD_LOCK_AFTER_DEMOS demos and
 * still has no active paid course — matching the client's "once user completes
 * his trial, and doesn't have any other course going on" requirement, gated at
 * actual attendance (a COMPLETED class) rather than at assignment/booking time.
 */
export async function getTrialStatus({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    // Attended-demo count, not raw request count — see countDemoTrialsUsed comment.
    const demoTrialsUsed = await countDemoTrialsUsed(user.id);
    const demoTrialLimit = await getDemoTrialLimit(user.id);

    // Active paid course = enrolled in a bundle-backed batch with a paid
    // payment. Deliberately NOT gated on batches.approved: a paid purchase
    // auto-creates its batch immediately but it stays unapproved until an
    // admin finishes teacher/schedule assignment (can take a while) -- gating
    // on approved here locked a student who had ALREADY PAID back out to the
    // purchase page, which is exactly backwards (and meant they never even
    // saw the "payment received, setup in progress" banner on the dashboard,
    // since they were redirected away from it before ever reaching it).
    // Paying is what should end the trial phase, not admin's approval step.
    const activeCourseRows = await db.select({ batchId: batches.id })
      .from(batchStudents)
      .innerJoin(batches, eq(batches.id, batchStudents.batchId))
      .innerJoin(payments, and(eq(payments.batchId, batches.id), eq(payments.studentId, user.id)))
      .where(and(
        eq(batchStudents.studentId, user.id),
        isNotNull(batches.bundleId),
        eq(payments.status, 'paid'),
      ))
      .limit(1);
    const hasActiveCourse = activeCourseRows.length > 0;

    const locked = demoTrialsUsed >= DASHBOARD_LOCK_AFTER_DEMOS && !hasActiveCourse;

    return { success: true, demoTrialsUsed, demoTrialLimit, hasActiveCourse, locked };
  } catch (err: any) {
    console.error('getTrialStatus Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Course selection (bundle purchase → auto-pooled draft batch, replaces the old
// "Request Full Batch" form — see qa-findings.md for the client's requirements)
// ──────────────────────────────────────────────────────────────────────────────

export async function getCourseSelectionData({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const studentId = await resolveActingStudentId(user, query?.childId);

    const prefRows = await db.select().from(studentPreferences)
      .where(eq(studentPreferences.studentId, studentId)).limit(1);
    const pref = prefRows[0];

    const demoRequests = await db.select().from(studentRequests)
      .where(and(eq(studentRequests.studentId, studentId), eq(studentRequests.requestType, 'demo')))
      .orderBy(desc(studentRequests.createdAt));

    // Active (still-relevant) bundle purchases for this student — used to flag
    // bundles that would double-cover an already-paid subject.
    const purchaseRequests = await db.select().from(studentRequests)
      .where(and(
        eq(studentRequests.studentId, studentId),
        eq(studentRequests.requestType, 'batch'),
        inArray(studentRequests.status, ['pending', 'assigned']),
      ));
    const purchasedBundleIds = new Set(purchaseRequests.map((r) => r.bundleId).filter((id): id is string => !!id));
    const purchasedSubjects = new Set(purchaseRequests.flatMap((r) => JSON.parse(r.subjects || '[]') as string[]));

    const allDemos = demoRequests.map((d) => ({
      id: d.id,
      subjects: JSON.parse(d.subjects || '[]') as string[],
      grade: d.grade,
      createdAt: d.createdAt,
    }));

    // Only demos with at least one subject not yet purchased are worth showing
    // in the picker — a demo where every subject has already been bought has
    // nothing left to act on. This can theoretically hide a demo whose subjects
    // happen to coincidentally overlap an unrelated purchase (there's no
    // reliable link in the data model between "this demo" and "the bundle it
    // converted into"), but the client has asked for this simplification
    // explicitly over that edge case; the per-bundle alreadyRequested/
    // subjectConflict flags below still prevent any actual double-purchase
    // regardless of which demo is selected.
    const availableDemos = allDemos.filter((d) => !d.subjects.some((s) => purchasedSubjects.has(s)));

    const requestedDemoId = query?.demoRequestId as string | undefined;
    const isAllSelected = requestedDemoId === 'all';
    const selectedDemo = isAllSelected
      ? undefined
      : (requestedDemoId && availableDemos.find((d) => d.id === requestedDemoId)) || availableDemos[0];

    const demoSubjects: string[] = selectedDemo?.subjects || [];
    const grade = selectedDemo?.grade || pref?.grade || '';

    const allBundles = await db.select().from(bundles).orderBy(bundles.createdAt);
    const serialized = allBundles.map(serializeBundle);
    // Student-facing price is always the post-discount effective price — the raw
    // admin-editable base price (serializeBundle's own monthlyPrice/pricingBySize)
    // never reaches this response. listPrice keeps its existing manual-override
    // behavior, falling back to the raw base price as the strike-through compare
    // price only when a discount is active and admin hasn't set one explicitly.
    const gradeBundles = (grade ? serialized.filter((b) => b.grades.includes(grade)) : serialized)
      .map((b) => ({
        ...b,
        alreadyRequested: purchasedBundleIds.has(b.id),
        subjectConflict: !purchasedBundleIds.has(b.id) && b.subjects.some((s: string) => purchasedSubjects.has(s)),
        listPrice: b.listPrice || (b.discountLabel ? b.monthlyPrice : null),
        monthlyPrice: b.effectiveMonthlyPrice,
        pricingBySize: b.effectivePricingBySize,
      }));

    // Recommendations are computed from the same already-discounted,
    // already-request-flagged bundle list students actually see and can buy —
    // never from raw admin pricing — so the "Nx more value" claim always
    // matches what checkout would actually charge.
    const recommendationSettings = await getRecommendationSettings();
    const recommendations = buildFlexValueRecommendations(gradeBundles, demoSubjects, grade, recommendationSettings);

    return {
      success: true,
      demoSubjects,
      grade,
      bundles: gradeBundles,
      recommendations,
      availableDemos,
      selectedDemoId: isAllSelected ? 'all' : (selectedDemo?.id || null),
    };
  } catch (err: any) {
    console.error('getCourseSelectionData Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message.startsWith('Forbidden:')) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// purchaseBundle (the old direct-mark-paid flow) has been replaced by
// createCheckoutSession + verifyCheckoutPayment below — payment is now a real
// Razorpay Payment Link, verified server-side before anything gets fulfilled.

// Resolves the real discount definition for a code — validates active/expiry/usage-cap
// but does NOT increment usedCount (that only happens once checkout actually succeeds,
// via applyPromoUsage below). Shared by the student-facing preview and checkout itself
// so "will this code work" and "did it actually apply" can never disagree.
async function resolvePromoCode(code: string): Promise<{ id: string; discountType: 'percent' | 'flat'; discountValue: number } | { error: string }> {
  const rows = await db.select().from(promoCodes).where(eq(promoCodes.code, code.trim().toUpperCase())).limit(1);
  const promo = rows[0];
  if (!promo) return { error: 'Invalid promo code.' };
  if (!promo.active) return { error: 'This promo code is no longer active.' };
  if (promo.expiresAt && promo.expiresAt.getTime() < Date.now()) return { error: 'This promo code has expired.' };
  if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) return { error: 'This promo code has reached its usage limit.' };
  return { id: promo.id, discountType: promo.discountType, discountValue: promo.discountValue };
}

function computeDiscount(discountType: 'percent' | 'flat', discountValue: number, rawTotal: number): number {
  const raw = discountType === 'percent' ? Math.round((rawTotal * discountValue) / 100) : discountValue;
  return Math.max(0, Math.min(raw, rawTotal));
}

// Student-facing preview: "does this code work, and what would it save on this cart"
// — no DB writes, so re-checking as the cart changes (or re-typing a code) is free.
export async function previewPromoCode({ body, headers, set }: any) {
  try {
    await verifyToken(headers['authorization']);
    const { code, cartTotal } = body;
    if (!code) { set.status = 400; return { success: false, error: 'code is required.' }; }
    const resolved = await resolvePromoCode(code);
    if ('error' in resolved) { set.status = 400; return { success: false, error: resolved.error }; }
    const rawTotal = Number(cartTotal) || 0;
    const discount = computeDiscount(resolved.discountType, resolved.discountValue, rawTotal);
    return {
      success: true,
      promo: { code: code.trim().toUpperCase(), discountType: resolved.discountType, discountValue: resolved.discountValue },
      discount,
    };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Resolves "which student is this course-selection request actually for" — a
// student acting on their own behalf just gets their own id back (unchanged
// behavior). A parent MUST supply childId and be linked to that exact child in
// parentStudentLink, verified fresh on every call — this is the one check that
// makes "a parent can only ever act for their own linked children" actually true
// server-side, not just something the parents app's UI happens to enforce.
export async function resolveActingStudentId(user: { id: string; roles: string[] }, requestedChildId?: string): Promise<string> {
  if (user.roles.includes('PARENT') && requestedChildId) {
    const row = await db.select().from(parentStudentLink)
      .where(and(eq(parentStudentLink.parentId, user.id), eq(parentStudentLink.studentId, requestedChildId)))
      .limit(1);
    if (row.length === 0) throw new Error('Forbidden: not linked to this child.');
    return requestedChildId;
  }
  return user.id;
}

// Which subjects this student already has an active purchase covering — a
// bundle whose subjects overlap any of these would double-charge for the
// same subject. Shared so what course-selection DISPLAYS as "already
// covered" and what checkout actually ENFORCES can never drift apart.
async function getPurchasedSubjects(studentId: string): Promise<Set<string>> {
  const purchaseRequests = await db.select({ subjects: studentRequests.subjects }).from(studentRequests)
    .where(and(
      eq(studentRequests.studentId, studentId),
      eq(studentRequests.requestType, 'batch'),
      inArray(studentRequests.status, ['pending', 'assigned']),
    ));
  return new Set(purchaseRequests.flatMap((r) => JSON.parse(r.subjects || '[]') as string[]));
}

// Shared by resolveCartForCheckout (phase 1, before redirecting to Razorpay) and
// fulfillCheckoutSession (phase 2, only once payment is confirmed) — resolves each
// cart item's real bundle + raw price server-side and rejects anything already
// requested, so the price actually charged can never come from anything the client
// sent, and the fulfillment step can never re-derive a different price than what
// was actually charged.
//
// Also the hard server-side gate on WHICH bundles this student may buy at all —
// course-selection's UI only ever shows grade-matched, non-conflicting bundles,
// but that's just what's rendered; nothing stopped a tampered request from
// swapping in an arbitrary bundleId (wrong grade, or a subject already covered by
// another purchase) before this check existed. Re-derives the same eligibility
// getCourseSelectionData uses to decide what to show, and rejects instead of
// merely hiding.
async function resolveCartItems(
  studentId: string,
  items: { bundleId: string; batchSizePreference: any }[],
): Promise<
  | { error: string; status: number }
  | { resolvedItems: { bundleId: string; batchSizePreference: any; bundle: typeof bundles.$inferSelect; rawAmount: number }[]; rawTotal: number }
> {
  if (!Array.isArray(items) || items.length === 0) return { error: 'At least one item is required.', status: 400 };
  for (const item of items) {
    if (!item.bundleId || !SIZE_TO_MAX_STUDENTS[item.batchSizePreference]) {
      return { error: 'Each item needs a bundleId and a valid batchSizePreference.', status: 400 };
    }
  }

  const studentGradeRows = await db.select({ grade: studentPreferences.grade }).from(studentPreferences)
    .where(eq(studentPreferences.studentId, studentId)).limit(1);
  const studentGrade = studentGradeRows[0]?.grade || '';
  const purchasedSubjects = await getPurchasedSubjects(studentId);

  const resolvedItems: { bundleId: string; batchSizePreference: any; bundle: typeof bundles.$inferSelect; rawAmount: number }[] = [];
  for (const item of items) {
    const bundleRows = await db.select().from(bundles).where(eq(bundles.id, item.bundleId)).limit(1);
    if (bundleRows.length === 0) return { error: 'One of the bundles in your cart no longer exists.', status: 404 };
    const bundle = bundleRows[0];

    const existingRequest = await db.select().from(studentRequests)
      .where(and(eq(studentRequests.studentId, studentId), eq(studentRequests.bundleId, item.bundleId)))
      .limit(1);
    if (existingRequest.length > 0) return { error: `You've already requested "${bundle.name}".`, status: 409 };

    const bundleGrades: string[] = JSON.parse(bundle.grades || '[]');
    if (studentGrade && !bundleGrades.includes(studentGrade)) {
      return { error: `"${bundle.name}" isn't offered for your grade.`, status: 403 };
    }
    const bundleSubjects: string[] = JSON.parse(bundle.subjects || '[]');
    if (bundleSubjects.some((s) => purchasedSubjects.has(s))) {
      return { error: `You already have an active purchase covering a subject in "${bundle.name}".`, status: 409 };
    }

    const pricingBySize = bundle.pricingBySize ? JSON.parse(bundle.pricingBySize) : null;
    if (pricingBySize && Object.keys(pricingBySize).length > 0 && !(item.batchSizePreference in pricingBySize)) {
      return { error: `"${bundle.name}" doesn't offer the ${item.batchSizePreference} size.`, status: 400 };
    }
    const baseAmount = pricingBySize?.[item.batchSizePreference] ?? bundle.monthlyPrice;
    // Apply the same admin-set discount here that the student saw on the
    // course-selection card (getCourseSelectionData) — this is the one place
    // that actually charges money, so it must derive the price the identical
    // way rather than trusting anything the client echoed back.
    const rawAmount = applyBundleDiscount(baseAmount, bundle.discountType, bundle.discountValue);
    resolvedItems.push({ bundleId: item.bundleId, batchSizePreference: item.batchSizePreference, bundle, rawAmount });
  }

  const rawTotal = resolvedItems.reduce((sum, i) => sum + i.rawAmount, 0);
  return { resolvedItems, rawTotal };
}

// Applies the "confirm your details" step collected in the pre-checkout modal
// to the student's existing profile — same fields/shape as upsertStudentPreferences,
// factored out so checkout doesn't duplicate that upsert logic. Update-only: a
// student reaching checkout always already has a studentPreferences row (grade
// is required to even see the bundle catalog), so there's no first-time-insert
// case to handle here.
export async function applyConfirmedProfileFields(studentId: string, fields: {
  officialName?: string; officialPhone?: string; gender?: string; city?: string; parentName?: string; parentPhone?: string;
}): Promise<void> {
  const clean: Record<string, string | null> = {};
  if (fields.officialName !== undefined) clean.officialName = fields.officialName || null;
  if (fields.officialPhone !== undefined) clean.officialPhone = fields.officialPhone || null;
  if (fields.gender !== undefined) clean.gender = fields.gender || null;
  if (fields.city !== undefined) clean.city = fields.city || null;
  if (fields.parentName !== undefined) clean.parentName = fields.parentName || null;
  if (fields.parentPhone !== undefined) clean.parentPhone = fields.parentPhone || null;
  if (Object.keys(clean).length === 0) return;
  await db.update(studentPreferences).set({ ...clean, updatedAt: new Date() }).where(eq(studentPreferences.studentId, studentId));
}

// Phase 1: student clicked Checkout. Client sends {bundleId, batchSizePreference,
// preferredTimeSlot?} pairs + an optional promo code — never an amount. Server
// resolves the real price, records a pending checkout_sessions row (source of
// truth for what to fulfill once paid), creates a Razorpay Order for the exact
// total, and hands the frontend only what Checkout.js needs to open its modal.
// Nothing in batches/payments/studentRequests exists yet.
export async function createCheckoutSession({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { items, promoCode, childId, profile } = body as {
      items: { bundleId: string; batchSizePreference: any; preferredTimeSlot?: string }[];
      promoCode?: string;
      childId?: string;
      profile?: { officialName?: string; officialPhone?: string; gender?: string; city?: string; parentName?: string; parentPhone?: string };
    };
    const studentId = await resolveActingStudentId(user, childId);
    const isParentPaying = user.roles.includes('PARENT') && studentId !== user.id;

    const resolved = await resolveCartItems(studentId, items);
    if ('error' in resolved) { set.status = resolved.status; return { success: false, error: resolved.error }; }
    const { resolvedItems, rawTotal } = resolved;

    let discountTotal = 0;
    if (promoCode) {
      const promoResolved = await resolvePromoCode(promoCode);
      if ('error' in promoResolved) { set.status = 400; return { success: false, error: promoResolved.error }; }
      discountTotal = computeDiscount(promoResolved.discountType, promoResolved.discountValue, rawTotal);
    }
    const totalAmount = Math.max(0, rawTotal - discountTotal);
    if (totalAmount <= 0) { set.status = 400; return { success: false, error: 'Cart total must be greater than ₹0.' }; }

    // preferredTimeSlot travels through untouched from the client — it's a
    // scheduling hint for admin (surfaced on the pending-approval batch, see
    // verifyCheckoutPayment), never used in pricing/eligibility, so it doesn't
    // need to go through resolveCartItems at all.
    const timeSlotByBundleId = new Map(items.map((i) => [i.bundleId, (i.preferredTimeSlot || '').trim().slice(0, 100) || null]));

    const [session] = await db.insert(checkoutSessions).values({
      studentId,
      itemsJson: JSON.stringify(resolvedItems.map((i) => ({
        bundleId: i.bundleId,
        batchSizePreference: i.batchSizePreference,
        preferredTimeSlot: timeSlotByBundleId.get(i.bundleId) || null,
      }))),
      // Staged, not applied — see checkoutSessions.profileJson. A student who
      // abandons/fails payment shouldn't have their real profile silently
      // overwritten by an edit they made on the way to a purchase that never
      // went through (applyConfirmedProfileFields only ever runs from
      // verifyCheckoutPayment, after the signature is verified).
      profileJson: profile ? JSON.stringify(profile) : null,
      promoCode: promoCode ? promoCode.trim().toUpperCase() : null,
      rawTotal,
      discountTotal,
      totalAmount,
      paidByUserId: isParentPaying ? user.id : null,
    }).returning();

    // Razorpay's customer block is about who is PAYING (contact details for the
    // receipt/confirmation), not who the course is for — a parent's own phone,
    // not the child's.
    const payerPhoneRow = isParentPaying
      ? await db.select({ phone: parents.phone }).from(parents).where(eq(parents.id, user.id)).limit(1)
      : await db.select({ phone: students.phone }).from(students).where(eq(students.id, studentId)).limit(1);
    const studentRow = payerPhoneRow[0];

    let order;
    try {
      order = await createOrder({
        amountRupees: totalAmount,
        receipt: session.id,
        notes: { checkoutSessionId: session.id, studentId, paidByUserId: isParentPaying ? user.id : '' },
      });
    } catch (err: any) {
      await db.update(checkoutSessions).set({ status: 'failed' }).where(eq(checkoutSessions.id, session.id));
      console.error('[Razorpay] Order creation failed:', err);
      set.status = 502;
      return { success: false, error: `Could not start payment: ${err.message}` };
    }

    await db.update(checkoutSessions).set({
      razorpayOrderId: order.id,
    }).where(eq(checkoutSessions.id, session.id));

    // Everything Checkout.js needs to open its own in-page modal client-side —
    // no redirect URL at all, the student never leaves course-selection.
    return {
      success: true,
      checkoutSessionId: session.id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      totalAmount,
      customer: {
        name: user.fullName || 'Flextudy Student',
        email: user.email,
        contact: studentRow?.phone || undefined,
      },
      description: `${resolvedItems.length} course${resolvedItems.length > 1 ? 's' : ''}: ${resolvedItems.map((i) => i.bundle.name).join(', ')}`,
    };
  } catch (err: any) {
    console.error('createCheckoutSession Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Phase 2: Razorpay redirected the browser back to the frontend's callback route
// with the payment outcome. This is the ONLY place batches/payments/studentRequests
// actually get created — the exact same per-item batch-matching/creation logic that
// used to live directly in checkout, now gated on a verified, confirmed payment.
// Idempotent: re-verifying an already-fulfilled session just returns the same result
// instead of double-creating anything (a student refreshing the callback page, or
// Razorpay's own callback firing twice, can't double-enroll them).
export async function verifyCheckoutPayment({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const {
      checkoutSessionId,
      razorpay_payment_id: paymentId,
      razorpay_order_id: orderId,
      razorpay_signature: signature,
    } = body;

    if (!checkoutSessionId || !paymentId || !orderId || !signature) {
      set.status = 400; return { success: false, error: 'Missing payment verification fields.' };
    }

    const sessionRows = await db.select().from(checkoutSessions).where(eq(checkoutSessions.id, checkoutSessionId)).limit(1);
    if (sessionRows.length === 0) { set.status = 404; return { success: false, error: 'Checkout session not found.' }; }
    const session = sessionRows[0];
    // Owned either by the student who checked out for themselves, or by the
    // parent who paid on their behalf (session.paidByUserId, stamped at
    // createCheckoutSession time) — never anyone else.
    if (session.studentId !== user.id && session.paidByUserId !== user.id) {
      set.status = 403; return { success: false, error: 'This checkout session does not belong to you.' };
    }
    const studentId = session.studentId;

    // Already fulfilled (Checkout.js's handler firing twice, a retried request, etc.) —
    // return the same result instead of erroring or re-processing.
    if (session.status === 'paid' && session.fulfilledBatchIdsJson) {
      return { success: true, results: JSON.parse(session.fulfilledBatchIdsJson), alreadyProcessed: true };
    }

    let validSignature = false;
    try {
      validSignature = verifyOrderPaymentSignature({ orderId, paymentId, signature });
    } catch (err: any) {
      set.status = 500; return { success: false, error: err.message };
    }
    if (!validSignature || orderId !== session.razorpayOrderId) {
      await db.update(checkoutSessions).set({ status: 'failed' }).where(eq(checkoutSessions.id, session.id));
      set.status = 400; return { success: false, error: 'Payment verification failed — this does not look like a genuine Razorpay callback.' };
    }

    // Genuinely confirmed — apply the staged profile edit now (not before; see
    // profileJson) and fulfill exactly what was locked in at checkout time.
    if (session.profileJson) {
      try {
        await applyConfirmedProfileFields(studentId, JSON.parse(session.profileJson));
      } catch (e) { console.warn('[Checkout] Failed to apply confirmed profile fields:', session.id, e); }
    }
    const items: { bundleId: string; batchSizePreference: any; preferredTimeSlot?: string | null }[] = JSON.parse(session.itemsJson);
    const timeSlotByBundleId = new Map(items.map((i) => [i.bundleId, i.preferredTimeSlot || null]));
    const resolved = await resolveCartItems(studentId, items);
    if ('error' in resolved) {
      // Something changed between checkout and payment (bundle deleted, etc.) — the
      // student already paid, so this needs a human, not a silent failure.
      console.error('[Checkout] Payment confirmed but items no longer resolve:', session.id, resolved.error);
      set.status = 500; return { success: false, error: `Payment succeeded but we couldn't finish enrollment: ${resolved.error}. Contact support with reference ${session.id}.` };
    }
    const { resolvedItems, rawTotal } = resolved;

    let discountRemaining = session.discountTotal;
    const results: { bundleId: string; batchId: string; amount: number; requestId: string; bundleName: string }[] = [];

    for (let i = 0; i < resolvedItems.length; i++) {
      const { bundleId, batchSizePreference, bundle, rawAmount } = resolvedItems[i];
      const isLast = i === resolvedItems.length - 1;
      const itemDiscount = isLast
        ? discountRemaining
        : rawTotal > 0
          ? Math.round((rawAmount / rawTotal) * session.discountTotal)
          : 0;
      discountRemaining -= itemDiscount;
      const amount = Math.max(0, rawAmount - itemDiscount);

      const maxStudents = SIZE_TO_MAX_STUDENTS[batchSizePreference];
      const bundleSubjects: string[] = JSON.parse(bundle.subjects || '[]');
      const bundleGrades: string[] = JSON.parse(bundle.grades || '[]');

      const draftBatches = await db.select().from(batches)
        .where(and(eq(batches.bundleId, bundleId), eq(batches.approved, false), eq(batches.maxStudents, maxStudents)));

      let targetBatch: typeof draftBatches[number] | null = null;
      for (const b of draftBatches) {
        const countRows = await db.select({ cnt: count() }).from(batchStudents).where(eq(batchStudents.batchId, b.id));
        if (Number(countRows[0]?.cnt || 0) < maxStudents) { targetBatch = b; break; }
      }

      if (!targetBatch) {
        const teacherRows = await db.select({ id: teachers.id }).from(teachers);
        let pickedTeacherId: string | null = null;
        for (const t of teacherRows) {
          const existing = await db.select({ subject: batches.subject }).from(batches).where(eq(batches.teacherId, t.id));
          if (existing.some((e) => bundleSubjects.some((s) => e.subject.includes(s)))) {
            pickedTeacherId = t.id;
            break;
          }
        }
        if (!pickedTeacherId) pickedTeacherId = teacherRows[0]?.id || null;
        if (!pickedTeacherId) {
          console.error('[Checkout] No teacher available to fulfill paid bundle:', bundle.name, session.id);
          continue; // payment already happened — skip this item rather than lose the whole loop, flagged for admin follow-up
        }

        const now = new Date();
        const daysUntilMonday = (8 - now.getDay()) % 7 || 7;
        const placeholderStart = new Date(now.getTime() + daysUntilMonday * 86400000);

        const [newBatch] = await db.insert(batches).values({
          teacherId: pickedTeacherId,
          bundleId,
          subject: bundleSubjects.join(', '),
          grade: bundleGrades.join(', '),
          name: `${bundle.name} — pending approval — ${Date.now().toString(36)}`,
          availability: '{}',
          monthlyPrice: amount,
          maxStudents,
          startDate: placeholderStart,
          approved: false,
        }).returning();
        targetBatch = newBatch;
      }

      await db.insert(batchStudents).values({ batchId: targetBatch.id, studentId }).onConflictDoNothing();
      await db.insert(payments).values({
        batchId: targetBatch.id, studentId, amount, status: 'paid',
        razorpayOrderId: orderId, razorpayPaymentId: paymentId, paidAt: new Date(),
      }).onConflictDoNothing();

      let pref = (await db.select().from(studentPreferences).where(eq(studentPreferences.studentId, studentId)).limit(1))[0];
      if (!pref) {
        pref = (await db.insert(studentPreferences).values({ studentId, grade: bundleGrades[0] || '' }).returning())[0];
      }

      // Logged one request per item (not one request for the whole cart) — admin
      // sees each course purchased as its own separate request/approval, same as
      // if the student had checked out one at a time.
      const [request] = await db.insert(studentRequests).values({
        studentId,
        preferenceId: pref.id,
        requestType: 'batch',
        status: 'assigned',
        grade: bundleGrades[0] || pref.grade || '',
        subjects: JSON.stringify(bundleSubjects),
        bundleId,
        // The student's preferred time slot for THIS bundle, collected in the
        // pre-checkout modal — demoTimeSlot doubles as the generic "preferred
        // time" field for both request types, admin sees it on the pending-
        // approval batch when building the real schedule.
        demoTimeSlot: timeSlotByBundleId.get(bundleId) || null,
        batchSizePreference,
        assignedBatchId: targetBatch.id,
      }).returning();

      results.push({ bundleId, batchId: targetBatch.id, amount, requestId: request.id, bundleName: bundle.name });

      try {
        const adminIds = await getAdminIds();
        const purchaserLabel = session.paidByUserId
          ? `${user.fullName || user.email} (parent)`
          : (user.fullName || user.email);
        await createBulkNotifications(adminIds, {
          category: 'ENROLLMENT',
          type: 'NEW_BUNDLE_PURCHASE',
          title: 'New bundle purchase',
          message: newBundlePurchase(purchaserLabel, bundle.name, batchSizePreference),
          metadata: { studentId, paidByUserId: session.paidByUserId || undefined, batchId: targetBatch.id, requestId: request.id },
        });
      } catch (e) { console.warn('[Notify] Failed to notify admins:', e); }

      try {
        const [studentRow] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, studentId)).limit(1);
        const studentName = studentRow?.fullName || 'Your child';
        await notifyStudentAndParents(studentId, {
          category: 'ENROLLMENT',
          type: 'BUNDLE_PURCHASED',
          studentMessage: `Your purchase of "${bundle.name}" (${batchSizePreference}) was successful — an admin will confirm your batch shortly.`,
          parentMessage: `${studentName}'s purchase of "${bundle.name}" (${batchSizePreference}) was successful — an admin will confirm the batch shortly.`,
          title: 'Purchase successful',
          metadata: { studentId, batchId: targetBatch.id, bundleId },
          email: true,
        });
      } catch (e) { console.warn('[Notify] Failed to notify student/parents of purchase:', e); }
    }

    if (session.promoCode) {
      const promoRows = await db.select().from(promoCodes).where(eq(promoCodes.code, session.promoCode)).limit(1);
      if (promoRows[0]) {
        await db.update(promoCodes).set({ usedCount: sqlOp`${promoCodes.usedCount} + 1` }).where(eq(promoCodes.id, promoRows[0].id));
      }
    }

    await db.update(checkoutSessions).set({
      status: 'paid',
      razorpayPaymentId: paymentId,
      fulfilledBatchIdsJson: JSON.stringify(results),
      paidAt: new Date(),
    }).where(eq(checkoutSessions.id, session.id));

    return { success: true, results };
  } catch (err: any) {
    console.error('verifyCheckoutPayment Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Student-facing payment history — every payment row across every batch they've
// ever enrolled in, newest first, joined with the batch/bundle for real context
// instead of a bare list of ₹ amounts.
export async function getStudentPaymentHistory({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const studentId = await resolveActingStudentId(user, query?.childId);
    const rows = await db.select({
      payment: payments,
      batchName: batches.name,
      subject: batches.subject,
      grade: batches.grade,
    })
      .from(payments)
      .innerJoin(batches, eq(payments.batchId, batches.id))
      .where(eq(payments.studentId, studentId))
      .orderBy(desc(payments.createdAt));

    return {
      success: true,
      payments: rows.map((r) => ({
        id: r.payment.id,
        amount: r.payment.amount,
        status: r.payment.status,
        batchName: r.batchName,
        subject: r.subject,
        grade: r.grade,
        razorpayPaymentId: r.payment.razorpayPaymentId,
        createdAt: r.payment.createdAt,
        paidAt: r.payment.paidAt,
      })),
    };
  } catch (err: any) {
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Forbidden:')) { set.status = 403; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Promo code management
// ──────────────────────────────────────────────────────────────────────────────

function serializePromoCode(p: typeof promoCodes.$inferSelect) {
  return {
    id: p.id,
    code: p.code,
    discountType: p.discountType,
    discountValue: p.discountValue,
    active: p.active,
    maxUses: p.maxUses,
    usedCount: p.usedCount,
    expiresAt: p.expiresAt,
    createdAt: p.createdAt,
  };
}

const VALID_DISCOUNT_TYPES = ['percent', 'flat'];

export async function getPromoCodesAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(promoCodes).orderBy(desc(promoCodes.createdAt));
    return { success: true, promoCodes: rows.map(serializePromoCode) };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function createPromoCodeAdmin({ body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const { code, discountType, discountValue, active, maxUses, expiresAt } = body;
    if (!code || typeof code !== 'string' || code.trim().length < 3) {
      set.status = 400; return { success: false, error: 'code must be at least 3 characters.' };
    }
    if (!VALID_DISCOUNT_TYPES.includes(discountType)) {
      set.status = 400; return { success: false, error: `discountType must be one of: ${VALID_DISCOUNT_TYPES.join(', ')}.` };
    }
    const value = Number(discountValue);
    if (!Number.isFinite(value) || value <= 0) {
      set.status = 400; return { success: false, error: 'discountValue must be a positive number.' };
    }
    if (discountType === 'percent' && value > 100) {
      set.status = 400; return { success: false, error: 'A percent discount cannot exceed 100.' };
    }

    const inserted = await db.insert(promoCodes).values({
      code: code.trim().toUpperCase(),
      discountType,
      discountValue: Math.round(value),
      active: active !== undefined ? !!active : true,
      maxUses: maxUses !== undefined && maxUses !== null && maxUses !== '' ? Number(maxUses) : null,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    }).returning();
    return { success: true, promoCode: serializePromoCode(inserted[0]) };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.message?.includes('duplicate key')) { set.status = 409; return { success: false, error: 'A promo code with this code already exists.' }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function updatePromoCodeAdmin({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const { discountType, discountValue, active, maxUses, expiresAt } = body;
    const values: any = { };
    if (discountType !== undefined) {
      if (!VALID_DISCOUNT_TYPES.includes(discountType)) {
        set.status = 400; return { success: false, error: `discountType must be one of: ${VALID_DISCOUNT_TYPES.join(', ')}.` };
      }
      values.discountType = discountType;
    }
    if (discountValue !== undefined) {
      const value = Number(discountValue);
      if (!Number.isFinite(value) || value <= 0) {
        set.status = 400; return { success: false, error: 'discountValue must be a positive number.' };
      }
      values.discountValue = Math.round(value);
    }
    if (active !== undefined) values.active = !!active;
    if (maxUses !== undefined) values.maxUses = maxUses === null || maxUses === '' ? null : Number(maxUses);
    if (expiresAt !== undefined) values.expiresAt = expiresAt ? new Date(expiresAt) : null;

    const updated = await db.update(promoCodes).set(values).where(eq(promoCodes.id, params.id)).returning();
    if (updated.length === 0) { set.status = 404; return { success: false, error: 'Promo code not found.' }; }
    return { success: true, promoCode: serializePromoCode(updated[0]) };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function deletePromoCodeAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const deleted = await db.delete(promoCodes).where(eq(promoCodes.id, params.id)).returning();
    if (deleted.length === 0) { set.status = 404; return { success: false, error: 'Promo code not found.' }; }
    return { success: true };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Student Subject Slots
// ──────────────────────────────────────────────────────────────────────────────

export async function addStudentSubjectSlot({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { subject, availability, pricePerHour, grade } = body;

    if (!subject) { set.status = 400; return { success: false, error: 'subject is required.' }; }

    const prefRows = await db.select().from(studentPreferences)
      .where(eq(studentPreferences.studentId, user.id)).limit(1);
    if (prefRows.length === 0) {
      set.status = 400;
      return { success: false, error: 'Please set your grade/profile first.' };
    }

    const pref = prefRows[0];

    // Overlap check against existing student subject slots
    const existingSlots = await db.select({ id: studentSubjectSlots.id, availability: studentSubjectSlots.availability, subject: studentSubjectSlots.subject })
      .from(studentSubjectSlots)
      .where(eq(studentSubjectSlots.studentId, user.id));
    const overlap = findTimeOverlap(availability || {}, existingSlots);
    if (overlap) {
      set.status = 409; return { success: false, error: `Time conflict: ${overlap}` };
    }

    const inserted = await db.insert(studentSubjectSlots)
      .values({
        preferenceId: pref.id,
        studentId: user.id,
        subject,
        grade: grade || pref.grade,
        availability: JSON.stringify(availability || {}),
        pricePerHour: pricePerHour || 500,
      })
      .returning();

    // Reset request status
    await db.update(studentRequests)
      .set({ status: 'pending', updatedAt: new Date() })
      .where(eq(studentRequests.preferenceId, pref.id));

    // Notify admins about updated preferences
    try {
      const adminIds = await getAdminIds();
      await createBulkNotifications(adminIds, {
        category: 'ENROLLMENT',
        type: 'STUDENT_SLOT_ADDED',
        title: 'Student Added Subject',
        message: studentSlotAdded(user.fullName || user.email, subject),
        metadata: { studentId: user.id, subject, slotId: inserted[0].id }
      });
    } catch (e) { console.warn('[Notify] Failed to notify admins:', e); }

    return { success: true, slot: serializeSubjectSlot(inserted[0]) };
  } catch (err: any) {
    console.error('addStudentSubjectSlot Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function updateStudentSubjectSlot({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const existing = await db.select().from(studentSubjectSlots)
      .where(and(eq(studentSubjectSlots.id, params.id), eq(studentSubjectSlots.studentId, user.id)))
      .limit(1);
    if (existing.length === 0) { set.status = 404; return { success: false, error: 'Slot not found.' }; }

    // Overlap check when availability changes
    if (body.availability !== undefined) {
      const otherSlots = await db.select({ id: studentSubjectSlots.id, availability: studentSubjectSlots.availability, subject: studentSubjectSlots.subject })
        .from(studentSubjectSlots)
        .where(eq(studentSubjectSlots.studentId, user.id));
      const overlap = findTimeOverlap(body.availability, otherSlots, params.id);
      if (overlap) {
        set.status = 409; return { success: false, error: `Time conflict: ${overlap}` };
      }
    }

    const updates: any = { updatedAt: new Date() };
    if (body.subject !== undefined) updates.subject = body.subject;
    if (body.grade !== undefined) updates.grade = body.grade;
    if (body.availability !== undefined) updates.availability = JSON.stringify(body.availability);
    if (body.pricePerHour !== undefined) updates.pricePerHour = body.pricePerHour;

    const updated = await db.update(studentSubjectSlots)
      .set(updates).where(eq(studentSubjectSlots.id, params.id)).returning();

    return { success: true, slot: serializeSubjectSlot(updated[0]) };
  } catch (err: any) {
    console.error('updateStudentSubjectSlot Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function deleteStudentSubjectSlot({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const existing = await db.select().from(studentSubjectSlots)
      .where(and(eq(studentSubjectSlots.id, params.id), eq(studentSubjectSlots.studentId, user.id)))
      .limit(1);
    if (existing.length === 0) { set.status = 404; return { success: false, error: 'Slot not found.' }; }

    await db.delete(studentSubjectSlots).where(eq(studentSubjectSlots.id, params.id));

    return { success: true };
  } catch (err: any) {
    console.error('deleteStudentSubjectSlot Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Teacher / Student Batches
// ──────────────────────────────────────────────────────────────────────────────

// Additive pagination — a student's batch count is realistically small
// (nowhere near needing pages in practice), but every list endpoint in
// this pass gets the same page/pageSize=20/hasMore treatment for
// consistency and to not need revisiting if that ever changes. No
// `page` param (every existing caller) gets the exact same
// `{ success, batches }` shape as always.
function applyBatchesPagination(allBatches: any[], query: any) {
  if (!query?.page) return { success: true, batches: allBatches };
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = 20;
  const start = (page - 1) * pageSize;
  const pageBatches = allBatches.slice(start, start + pageSize);
  return { success: true, batches: pageBatches, page, hasMore: start + pageSize < allBatches.length };
}

export async function getStudentBatches({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    // A parent viewing a linked child's batches (e.g. the parents app's
    // billing/renewals view) passes ?childId= — resolves to the parent's
    // own id unchanged for every normal student self-call.
    const studentId = await resolveActingStudentId(user, query?.childId);

    // Find all batch IDs the student is enrolled in
    const enrolled = await db.select().from(batchStudents)
      .where(eq(batchStudents.studentId, studentId));

    if (enrolled.length === 0) {
      return { success: true, batches: [] };
    }

    const batchIds = enrolled.map(e => e.batchId);

    // Fetch batch details and teacher details
    const rows = await db.select({
      batchId: batches.id,
      studentSlotId: batchStudents.studentSlotId,
      teacherId: batches.teacherId,
      bundleId: batches.bundleId,
      subject: batches.subject,
      grade: batches.grade,
      name: batches.name,
      availability: batches.availability,
      monthlyPrice: batches.monthlyPrice,
      maxStudents: batches.maxStudents,
      startDate: batches.startDate,
      endDate: batches.endDate,
      createdAt: batches.createdAt,
      approved: batches.approved,
      renewalStatus: batches.renewalStatus,
      teacherName: users.fullName,
      teacherEmail: users.email,
    })
    .from(batches)
    .innerJoin(users, eq(batches.teacherId, users.id))
    .innerJoin(batchStudents, and(
      eq(batches.id, batchStudents.batchId),
      eq(batchStudents.studentId, studentId)
    ))
    .where(inArray(batches.id, batchIds))
    .orderBy(desc(batches.createdAt));

    const completionMap = await getBatchCompletionMap(batchIds);

    // Was 3 + 2*N sequential round trips (a count query + a student-list
    // query inside a per-batch loop) — same N+1 pattern already fixed in the
    // admin equivalent (getAllBatches) but missed here. Down to one query for
    // every batch's students, grouped in memory; count is just that group's
    // length, no separate COUNT query needed. Pagination (applyBatchesPagination
    // below) only slices the already-built result afterward — it never reduced
    // how many round trips it took to build it.
    const allStudents = await db.select({
      batchId: batchStudents.batchId,
      id: users.id, name: users.fullName, email: users.email,
    })
      .from(batchStudents)
      .innerJoin(users, eq(batchStudents.studentId, users.id))
      .where(inArray(batchStudents.batchId, batchIds));

    const studentsByBatch = new Map<string, { id: string; name: string; email: string }[]>();
    for (const s of allStudents) {
      const list = studentsByBatch.get(s.batchId) ?? [];
      list.push({ id: s.id, name: s.name, email: s.email });
      studentsByBatch.set(s.batchId, list);
    }

    const result = [];
    for (const r of rows) {
      const studentsInBatch = studentsByBatch.get(r.batchId) ?? [];
      const studentCount = studentsInBatch.length;

      result.push({
        id: r.batchId,
        studentSlotId: r.studentSlotId,
        teacherId: r.teacherId,
        bundleId: r.bundleId,
        isDemo: !r.bundleId,
        isCompleted: completionMap.get(r.batchId) || false,
        // A paid bundle purchase auto-creates a draft batch immediately
        // (see the checkout handler) so the student always sees *something*
        // right after paying, but it stays `approved: false` until an admin
        // finalizes teacher/schedule assignment. Surfaced so the frontend can
        // show a "payment received, waiting on batch setup" notice instead of
        // silently rendering a batch that isn't actually running yet.
        approved: r.approved,
        // 'none' | 'requested' | 'approved' — drives the Renew button's
        // state on completed non-demo batches (see renewalControllers.ts).
        renewalStatus: r.renewalStatus,
        subject: r.subject,
        grade: r.grade,
        name: r.name,
        availability: JSON.parse(r.availability || '{}'),
        monthlyPrice: r.monthlyPrice,
        maxStudents: r.maxStudents,
        startDate: r.startDate,
        endDate: r.endDate,
        studentCount: Number(studentCount),
        createdAt: r.createdAt,
        teacher: {
          id: r.teacherId,
          name: r.teacherName,
          email: r.teacherEmail
        },
        students: studentsInBatch
      });
    }

    return applyBatchesPagination(result, query);
  } catch (err: any) {
    console.error('getStudentBatches Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}


export async function getTeacherBatches({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select().from(batches)
      .where(and(eq(batches.teacherId, user.id), eq(batches.isDeleted, false)))
      .orderBy(desc(batches.createdAt));

    const batchIds = rows.map((b) => b.id);
    const completionMap = await getBatchCompletionMap(batchIds);

    // Was previously 2 queries PER batch (a count + a student list) in a
    // sequential loop — a teacher with a dozen batches meant 20+ awaited
    // round trips before this endpoint could respond, which is what made the
    // exercises page's batch dropdown feel like it hung. One batched query
    // for every batch's students, grouped in memory, instead.
    const allStudentRows = batchIds.length > 0
      ? await db.select({
          batchId: batchStudents.batchId,
          id: users.id,
          name: users.fullName,
          email: users.email,
        })
          .from(batchStudents)
          .innerJoin(users, eq(batchStudents.studentId, users.id))
          .where(inArray(batchStudents.batchId, batchIds))
      : [];

    const studentsByBatch = new Map<string, { id: string; name: string; email: string }[]>();
    for (const r of allStudentRows) {
      const list = studentsByBatch.get(r.batchId) || [];
      list.push({ id: r.id, name: r.name, email: r.email });
      studentsByBatch.set(r.batchId, list);
    }

    const result = rows.map((b) => {
      const studentsInBatch = studentsByBatch.get(b.id) || [];
      return {
        ...serializeBatch(b, studentsInBatch.length),
        students: studentsInBatch,
        isCompleted: completionMap.get(b.id) || false,
      };
    });

    return applyBatchesPagination(result, query);
  } catch (err: any) {
    console.error('getTeacherBatches Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Demo requests (read-only queue — allocation happens via manual batch
// creation below, not through an "assign teacher to slot" step anymore)
// ──────────────────────────────────────────────────────────────────────────────

export async function getStudentRequests({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select({
      requestId: studentRequests.id,
      studentId: studentRequests.studentId,
      status: studentRequests.status,
      requestType: studentRequests.requestType,
      grade: studentRequests.grade,
      boardPreferred: studentRequests.boardPreferred,
      subjects: studentRequests.subjects,
      demoTimeSlot: studentRequests.demoTimeSlot,
      notes: studentRequests.notes,
      assignedBatchId: studentRequests.assignedBatchId,
      createdAt: studentRequests.createdAt,
      updatedAt: studentRequests.updatedAt,
      preferenceId: studentPreferences.id,
      officialName: studentPreferences.officialName,
      officialPhone: studentPreferences.officialPhone,
      gender: studentPreferences.gender,
      city: studentPreferences.city,
      parentName: studentPreferences.parentName,
      parentPhone: studentPreferences.parentPhone,
      batchSizePreference: studentPreferences.batchSizePreference,
      studentName: users.fullName,
      studentEmail: users.email,
    })
    .from(studentRequests)
    .innerJoin(studentPreferences, eq(studentRequests.preferenceId, studentPreferences.id))
    .innerJoin(users, eq(studentRequests.studentId, users.id))
    .orderBy(desc(studentRequests.createdAt));

    const result = rows.map((r) => ({
      id: r.requestId,
      studentId: r.studentId,
      studentName: r.studentName,
      studentEmail: r.studentEmail,
      requestType: r.requestType,
      grade: r.grade,
      boardPreferred: r.boardPreferred,
      subjects: JSON.parse(r.subjects || '[]'),
      officialName: r.officialName,
      officialPhone: r.officialPhone,
      gender: r.gender,
      city: r.city,
      parentName: r.parentName,
      parentPhone: r.parentPhone,
      batchSizePreference: r.batchSizePreference,
      demoTimeSlot: r.demoTimeSlot,
      notes: r.notes || '',
      status: r.status,
      assignedBatchId: r.assignedBatchId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    const statusFilter = query?.status;
    let filtered = statusFilter && statusFilter !== 'all'
      ? result.filter(r => r.status === statusFilter)
      : result;

    const typeFilter = query?.type;
    if (typeFilter && typeFilter !== 'all') {
      filtered = filtered.filter(r => r.requestType === typeFilter);
    }

    return { success: true, requests: filtered };
  } catch (err: any) {
    console.error('getStudentRequests Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Admin: decline a demo/batch request. Reuses the existing 'no_match' status
// (requestStatusEnum only has pending/assigned/no_match — no schema change
// needed) rather than adding a literal "rejected" value; the frontend's
// filter just labels that state "Rejected" for consistency with the batches
// pending-approval queue's wording.
export async function rejectStudentRequest({ params, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const existingRows = await db.select().from(studentRequests).where(eq(studentRequests.id, params.id)).limit(1);
    if (existingRows.length === 0) { set.status = 404; return { success: false, error: 'Request not found.' }; }
    if (existingRows[0].status === 'assigned') {
      set.status = 409; return { success: false, error: 'This request is already assigned and cannot be rejected.' };
    }

    const [updated] = await db.update(studentRequests)
      .set({ status: 'no_match', updatedAt: new Date() })
      .where(eq(studentRequests.id, params.id))
      .returning();

    try {
      await createNotification({
        userId: updated.studentId,
        category: 'ENROLLMENT',
        type: 'REQUEST_REJECTED',
        title: 'Update on your request',
        message: 'We could not find a match for your request right now. Our team will follow up with next steps.',
        metadata: { requestId: updated.id },
        email: true,
      });
    } catch (e) { console.warn('[Notify] Failed to send request-rejection notification:', e); }

    return { success: true, request: updated };
  } catch (err: any) {
    console.error('rejectStudentRequest Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Directories for batch-creation allocation pickers
// ──────────────────────────────────────────────────────────────────────────────

/**
 * A batch only still occupies someone's schedule if at least one of its classes
 * hasn't finished yet. Demo batches are a single class — once its scheduled time
 * + duration has passed, the batch is over and shouldn't keep cluttering "current
 * schedule" displays or triggering conflict warnings forever. A class also counts
 * as finished if it was explicitly marked COMPLETED (e.g. ended early), even if
 * its scheduled end time technically hasn't elapsed yet — status is checked in
 * addition to, not instead of, the time window, since status can otherwise be
 * left stuck at APPROVED/ACTIVE forever if a class was never explicitly ended.
 */
async function filterToActiveBatchIds(batchIds: string[]): Promise<Set<string>> {
  const activeBatchIds = new Set<string>();
  if (batchIds.length === 0) return activeBatchIds;

  const classRows = await db.select({
    batchId: classes.batchId,
    scheduledFor: classes.scheduledFor,
    duration: classes.duration,
    status: classes.status,
  }).from(classes).where(inArray(classes.batchId, batchIds));

  const now = Date.now();
  for (const c of classRows) {
    if (!c.batchId) continue;
    if (c.status === 'COMPLETED') continue;
    const endsAt = new Date(c.scheduledFor).getTime() + (c.duration || 0) * 60000;
    if (endsAt >= now) activeBatchIds.add(c.batchId);
  }
  return activeBatchIds;
}

// Core query logic factored out so the combined /admin/batch-form-data
// endpoint (CreateBatchModal/EditBatchModal/ApproveBatchModal all need
// students+teachers+bundles together) can reuse it via Promise.all instead
// of the frontend firing this as a separate request from the other two.
async function fetchStudentsDirectory() {
    const rows = await db.select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      avatarUrl: users.avatarUrl,
      grade: studentPreferences.grade,
      boardPreferred: studentPreferences.boardPreferred,
      // Distinct from fullName/email above (account-level, from signup) —
      // these are what the checkout wizard's "confirm your details" step
      // actually writes to (see applyConfirmedProfileFields), so they're
      // the most recently-confirmed name/phone for this student.
      officialName: studentPreferences.officialName,
      officialPhone: studentPreferences.officialPhone,
      city: studentPreferences.city,
      gender: studentPreferences.gender,
      batchSizePreference: studentPreferences.batchSizePreference,
      demoTimeSlot: studentPreferences.demoTimeSlot,
      parentName: studentPreferences.parentName,
      parentPhone: studentPreferences.parentPhone,
      flexibleHours: students.flexibleHours,
      isBanned: users.isBanned,
      suspendedUntil: users.suspendedUntil,
      statusReason: users.statusReason,
    })
      .from(students)
      .innerJoin(users, eq(students.id, users.id))
      .leftJoin(studentPreferences, eq(studentPreferences.studentId, students.id))
      .where(isNull(users.deletedAt))
      .orderBy(users.fullName);

    // Was 3 sequential round trips PER STUDENT (a subject-slots select, a
    // batch-join select, and filterToActiveBatchIds' own select) — an
    // unpaginated platform-wide directory turned one request into hundreds
    // of sequential queries, the same pool-starvation pattern already fixed
    // in getAllBatches/getStudentBatches. Batched into 3 queries total
    // regardless of student count.
    const studentIds = rows.map((r) => r.id);

    const allSlots = studentIds.length > 0
      ? await db.select({
          studentId: studentSubjectSlots.studentId,
          id: studentSubjectSlots.id,
          subject: studentSubjectSlots.subject,
          grade: studentSubjectSlots.grade,
          pricePerHour: studentSubjectSlots.pricePerHour,
        }).from(studentSubjectSlots).where(inArray(studentSubjectSlots.studentId, studentIds))
      : [];
    const slotsByStudent = new Map<string, typeof allSlots>();
    for (const s of allSlots) {
      const list = slotsByStudent.get(s.studentId) ?? [];
      list.push(s);
      slotsByStudent.set(s.studentId, list);
    }

    const allBatchRows = studentIds.length > 0
      ? await db.select({
          studentId: batchStudents.studentId,
          id: batches.id,
          subject: batches.subject,
          grade: batches.grade,
          name: batches.name,
          availability: batches.availability,
          bundleId: batches.bundleId,
        })
          .from(batchStudents)
          .innerJoin(batches, eq(batches.id, batchStudents.batchId))
          .where(inArray(batchStudents.studentId, studentIds))
      : [];
    const batchRowsByStudent = new Map<string, typeof allBatchRows>();
    for (const b of allBatchRows) {
      const list = batchRowsByStudent.get(b.studentId) ?? [];
      list.push(b);
      batchRowsByStudent.set(b.studentId, list);
    }

    const activeBatchIds = await filterToActiveBatchIds(allBatchRows.map((b) => b.id));

    const result = rows.map((r) => {
      const slots = slotsByStudent.get(r.id) ?? [];
      const existingBatchRows = batchRowsByStudent.get(r.id) ?? [];
      const existingBatches = existingBatchRows
        .filter((b) => activeBatchIds.has(b.id))
        .map((b) => ({ ...b, availability: JSON.parse(b.availability || '{}') }));

      return { ...r, subjectSlots: slots, batchCount: existingBatchRows.length, existingBatches };
    });

    return signAvatarUrls(result);
}

export async function getStudentsDirectory({ headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }
    const students = await fetchStudentsDirectory();
    return { success: true, students };
  } catch (err: any) {
    console.error('getStudentsDirectory Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Same factoring as fetchStudentsDirectory above.
async function fetchTeachersDirectory() {
    const rows = await db.select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: teachers.phone,
      location: teachers.location,
      flexibleHours: teachers.flexibleHours,
      isBanned: users.isBanned,
      suspendedUntil: users.suspendedUntil,
      statusReason: users.statusReason,
      avatarUrl: users.avatarUrl,
    })
      .from(teachers)
      .innerJoin(users, eq(teachers.id, users.id))
      .where(isNull(users.deletedAt))
      .orderBy(users.fullName);

    // Same N+1 fix as getStudentsDirectory above — batched into 2 queries
    // total instead of 2 per teacher.
    const teacherIds = rows.map((r) => r.id);

    const allBatchRows = teacherIds.length > 0
      ? await db.select({
          teacherId: batches.teacherId,
          id: batches.id,
          subject: batches.subject,
          grade: batches.grade,
          name: batches.name,
          availability: batches.availability,
          bundleId: batches.bundleId,
        }).from(batches).where(inArray(batches.teacherId, teacherIds))
      : [];
    const batchRowsByTeacher = new Map<string, typeof allBatchRows>();
    for (const b of allBatchRows) {
      const list = batchRowsByTeacher.get(b.teacherId) ?? [];
      list.push(b);
      batchRowsByTeacher.set(b.teacherId, list);
    }

    const activeBatchIds = await filterToActiveBatchIds(allBatchRows.map((b) => b.id));

    const result = rows.map((r) => {
      const existingBatchRows = batchRowsByTeacher.get(r.id) ?? [];
      const existingBatches = existingBatchRows
        .filter((b) => activeBatchIds.has(b.id))
        .map((b) => ({ ...b, availability: JSON.parse(b.availability || '{}') }));

      return { ...r, existingBatches };
    });

    return signAvatarUrls(result);
}

export async function getTeachersDirectory({ headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }
    const teachers = await fetchTeachersDirectory();
    return { success: true, teachers };
  } catch (err: any) {
    console.error('getTeachersDirectory Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Combined endpoint for CreateBatchModal/EditBatchModal/ApproveBatchModal —
// all three need students-directory + teachers-directory + bundles together
// to populate their pickers, and used to fire them as 2-3 separate concurrent
// requests each. One request, three already-batched queries run in parallel.
export async function getBatchFormData({ headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }
    const [students, teachers, bundleRows] = await Promise.all([
      fetchStudentsDirectory(),
      fetchTeachersDirectory(),
      db.select().from(bundles).orderBy(desc(bundles.createdAt)),
    ]);
    // Raw rows store subjects/grades/boards/languages/subjectSchedule as JSON
    // text columns — serializeBundle is the single place that parses them
    // (see bundleControllers.ts). Returning bundleRows unparsed here made
    // ApproveBatchModal's `bundle.subjects` a STRING, not an array, and
    // `subjects.map(...)` threw "T.map is not a function" the instant the
    // modal rendered its subject badges.
    return { success: true, students, teachers, bundles: bundleRows.map(serializeBundle) };
  } catch (err: any) {
    console.error('getBatchFormData Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Full-detail single-teacher view for the admin directory's click-through modal —
// every field the platform actually has, not just the directory-row summary.
export async function getTeacherDetailAdmin({ params, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      avatarUrl: users.avatarUrl,
      isBanned: users.isBanned,
      suspendedUntil: users.suspendedUntil,
      statusReason: users.statusReason,
      phone: teachers.phone,
      location: teachers.location,
      preferredLanguage: teachers.preferredLanguage,
      qualification: teachers.qualification,
      yearsExperience: teachers.yearsExperience,
      subjectsTaught: teachers.subjectsTaught,
      bio: teachers.bio,
      verified: teachers.verified,
      flexibleHours: teachers.flexibleHours,
    })
      .from(teachers)
      .innerJoin(users, eq(teachers.id, users.id))
      .where(eq(teachers.id, params.id))
      .limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Teacher not found.' }; }
    const t = rows[0];

    const batchRows = await db.select({
      id: batches.id,
      name: batches.name,
      subject: batches.subject,
      grade: batches.grade,
      monthlyPrice: batches.monthlyPrice,
      approved: batches.approved,
      startDate: batches.startDate,
      bundleId: batches.bundleId,
    }).from(batches).where(eq(batches.teacherId, t.id)).orderBy(desc(batches.createdAt));

    const batchesWithCounts = [];
    const allStudentIds = new Set<string>();
    for (const b of batchRows) {
      const studentRows = await db.select({ studentId: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, b.id));
      studentRows.forEach((s) => allStudentIds.add(s.studentId));
      batchesWithCounts.push({ ...b, studentCount: studentRows.length, isDemo: !b.bundleId });
    }

    const [signedTeacher] = await signAvatarUrls([t]);

    return {
      success: true,
      teacher: {
        id: t.id,
        fullName: t.fullName,
        email: t.email,
        avatarUrl: signedTeacher.avatarUrl,
        phone: t.phone,
        location: t.location,
        preferredLanguage: t.preferredLanguage,
        qualification: t.qualification,
        yearsExperience: t.yearsExperience,
        subjectsTaught: safeJsonParse<string[]>(t.subjectsTaught, []),
        bio: t.bio,
        verified: t.verified,
        flexibleHours: t.flexibleHours,
        isBanned: t.isBanned,
        suspendedUntil: t.suspendedUntil,
        statusReason: t.statusReason,
        batches: batchesWithCounts,
        totalStudents: allStudentIds.size,
        activeBatchCount: batchesWithCounts.filter((b) => b.approved).length,
      },
    };
  } catch (err: any) {
    console.error('getTeacherDetailAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function updateTeacherAdmin({ params, body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const { fullName, phone, location, preferredLanguage, qualification, yearsExperience, subjectsTaught, bio, flexibleHours } = body;

    if (fullName !== undefined) {
      if (!fullName.trim()) { set.status = 400; return { success: false, error: 'fullName cannot be empty.' }; }
      await db.update(users).set({ fullName: fullName.trim() }).where(eq(users.id, params.id));
    }

    const teacherValues: any = {};
    if (phone !== undefined) teacherValues.phone = phone || null;
    if (location !== undefined) teacherValues.location = location || null;
    if (preferredLanguage !== undefined) teacherValues.preferredLanguage = preferredLanguage || null;
    if (qualification !== undefined) teacherValues.qualification = qualification || null;
    if (yearsExperience !== undefined) teacherValues.yearsExperience = yearsExperience === null || yearsExperience === '' ? null : Number(yearsExperience);
    if (subjectsTaught !== undefined) teacherValues.subjectsTaught = JSON.stringify(Array.isArray(subjectsTaught) ? subjectsTaught : []);
    if (bio !== undefined) teacherValues.bio = bio || null;
    if (flexibleHours !== undefined) teacherValues.flexibleHours = !!flexibleHours;

    if (Object.keys(teacherValues).length > 0) {
      await db.update(teachers).set(teacherValues).where(eq(teachers.id, params.id));
    }

    return { success: true };
  } catch (err: any) {
    console.error('updateTeacherAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Student-facing teacher profile — the "click your teacher's profile" analog of
// getStudentDetailForTeacher, scoped so a student can only see teachers they
// actually share a batch with. Replaces the old bare name+email+message modal.
export async function getTeacherDetailForStudent({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('STUDENT') && !user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: students or admins only.' };
    }
    const teacherId = params.teacherId;
    const isAdmin = user.roles.includes('ADMIN');

    const sharedBatchRows = await db.select({
      id: batches.id, name: batches.name, subject: batches.subject, grade: batches.grade,
      availability: batches.availability, monthlyPrice: batches.monthlyPrice, approved: batches.approved,
    })
      .from(batchStudents)
      .innerJoin(batches, eq(batchStudents.batchId, batches.id))
      .where(and(eq(batchStudents.studentId, user.id), eq(batches.teacherId, teacherId)));

    if (!isAdmin && sharedBatchRows.length === 0) {
      set.status = 403; return { success: false, error: "This teacher isn't in any of your batches." };
    }

    const rows = await db.select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: teachers.phone,
      location: teachers.location,
      preferredLanguage: teachers.preferredLanguage,
      qualification: teachers.qualification,
      yearsExperience: teachers.yearsExperience,
      subjectsTaught: teachers.subjectsTaught,
      bio: teachers.bio,
      verified: teachers.verified,
    })
      .from(teachers)
      .innerJoin(users, eq(teachers.id, users.id))
      .where(eq(teachers.id, teacherId))
      .limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Teacher not found.' }; }
    const t = rows[0];

    return {
      success: true,
      // Contact channels (email/phone) withheld — students get academic context
      // about a shared teacher, not a way to reach them outside platform messaging.
      teacher: {
        id: t.id,
        fullName: t.fullName,
        location: t.location,
        preferredLanguage: t.preferredLanguage,
        qualification: t.qualification,
        yearsExperience: t.yearsExperience,
        subjectsTaught: safeJsonParse<string[]>(t.subjectsTaught, []),
        bio: t.bio,
        verified: t.verified,
      },
      sharedBatches: sharedBatchRows.map((b) => ({ ...b, availability: safeJsonParse<Record<string, any>>(b.availability, {}) })),
    };
  } catch (err: any) {
    console.error('getTeacherDetailForStudent Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Full-detail single-student view for the admin directory's click-through modal.
export async function getStudentDetailAdmin({ params, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      avatarUrl: users.avatarUrl,
      isBanned: users.isBanned,
      suspendedUntil: users.suspendedUntil,
      statusReason: users.statusReason,
      phone: students.phone,
      location: students.location,
      preferredLanguage: students.preferredLanguage,
      flexibleHours: students.flexibleHours,
      demoTrialLimit: students.demoTrialLimit,
      grade: studentPreferences.grade,
      boardPreferred: studentPreferences.boardPreferred,
      languagePreferred: studentPreferences.languagePreferred,
      gender: studentPreferences.gender,
      city: studentPreferences.city,
      parentName: studentPreferences.parentName,
      parentPhone: studentPreferences.parentPhone,
      batchSizePreference: studentPreferences.batchSizePreference,
      demoTimeSlot: studentPreferences.demoTimeSlot,
      notes: studentPreferences.notes,
    })
      .from(students)
      .innerJoin(users, eq(students.id, users.id))
      .leftJoin(studentPreferences, eq(studentPreferences.studentId, students.id))
      .where(eq(students.id, params.id))
      .limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Student not found.' }; }
    const s = rows[0];

    const batchRows = await db.select({
      id: batches.id,
      name: batches.name,
      subject: batches.subject,
      grade: batches.grade,
      monthlyPrice: batches.monthlyPrice,
      approved: batches.approved,
      teacherId: batches.teacherId,
      bundleId: batches.bundleId,
    })
      .from(batchStudents)
      .innerJoin(batches, eq(batchStudents.batchId, batches.id))
      .where(eq(batchStudents.studentId, s.id))
      .orderBy(desc(batches.createdAt));

    const teacherIds = Array.from(new Set(batchRows.map((b) => b.teacherId)));
    const teacherRows = teacherIds.length > 0
      ? await db.select({ id: users.id, fullName: users.fullName }).from(users).where(inArray(users.id, teacherIds))
      : [];
    const teacherNameById = new Map(teacherRows.map((t) => [t.id, t.fullName]));

    const allPaymentRows = await db.select({
      id: payments.id,
      amount: payments.amount,
      status: payments.status,
      createdAt: payments.createdAt,
      paidAt: payments.paidAt,
      razorpayPaymentId: payments.razorpayPaymentId,
    }).from(payments).where(eq(payments.studentId, s.id)).orderBy(desc(payments.createdAt));
    const paymentRows = await filterRealPayments(allPaymentRows);

    const demoTrialsUsed = await countDemoTrialsUsed(s.id);
    const [signed] = await signAvatarUrls([s]);

    return {
      success: true,
      student: {
        id: s.id,
        fullName: s.fullName,
        email: s.email,
        avatarUrl: signed.avatarUrl,
        phone: s.phone,
        location: s.location,
        preferredLanguage: s.preferredLanguage,
        flexibleHours: s.flexibleHours,
        demoTrialLimit: s.demoTrialLimit,
        demoTrialsUsed,
        grade: s.grade,
        boardPreferred: s.boardPreferred,
        languagePreferred: s.languagePreferred,
        gender: s.gender,
        city: s.city,
        parentName: s.parentName,
        parentPhone: s.parentPhone,
        batchSizePreference: s.batchSizePreference,
        demoTimeSlot: s.demoTimeSlot,
        notes: s.notes,
        isBanned: s.isBanned,
        suspendedUntil: s.suspendedUntil,
        statusReason: s.statusReason,
        batches: batchRows.map((b) => ({ ...b, teacherName: teacherNameById.get(b.teacherId) || 'Unknown', isDemo: !b.bundleId })),
        payments: paymentRows,
        totalPaid: paymentRows.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0),
      },
    };
  } catch (err: any) {
    console.error('getStudentDetailAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function updateStudentAdmin({ params, body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const { fullName, phone, location, preferredLanguage, grade, boardPreferred, city, gender, parentName, parentPhone, flexibleHours, demoTrialLimit } = body;

    if (fullName !== undefined) {
      if (!fullName.trim()) { set.status = 400; return { success: false, error: 'fullName cannot be empty.' }; }
      await db.update(users).set({ fullName: fullName.trim() }).where(eq(users.id, params.id));
    }

    if (demoTrialLimit !== undefined) {
      const n = Number(demoTrialLimit);
      if (!Number.isInteger(n) || n < 0) {
        set.status = 400; return { success: false, error: 'demoTrialLimit must be a non-negative integer.' };
      }
    }

    const studentValues: any = {};
    if (phone !== undefined) studentValues.phone = phone || null;
    if (location !== undefined) studentValues.location = location || null;
    if (preferredLanguage !== undefined) studentValues.preferredLanguage = preferredLanguage || null;
    if (flexibleHours !== undefined) studentValues.flexibleHours = !!flexibleHours;
    if (demoTrialLimit !== undefined) studentValues.demoTrialLimit = Number(demoTrialLimit);
    if (Object.keys(studentValues).length > 0) {
      await db.update(students).set(studentValues).where(eq(students.id, params.id));
    }

    const prefValues: any = {};
    if (grade !== undefined && grade) prefValues.grade = grade;
    if (boardPreferred !== undefined) prefValues.boardPreferred = boardPreferred || null;
    if (city !== undefined) prefValues.city = city || null;
    if (gender !== undefined) prefValues.gender = gender || null;
    if (parentName !== undefined) prefValues.parentName = parentName || null;
    if (parentPhone !== undefined) prefValues.parentPhone = parentPhone || null;
    if (Object.keys(prefValues).length > 0) {
      const existing = await db.select({ id: studentPreferences.id }).from(studentPreferences).where(eq(studentPreferences.studentId, params.id)).limit(1);
      if (existing.length > 0) {
        await db.update(studentPreferences).set({ ...prefValues, updatedAt: new Date() }).where(eq(studentPreferences.studentId, params.id));
      } else if (prefValues.grade) {
        await db.insert(studentPreferences).values({ studentId: params.id, ...prefValues });
      }
    }

    return { success: true };
  } catch (err: any) {
    console.error('updateStudentAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Schedule generation
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Generates timetable entries + class records for each enabled day/slot in the
 * given availability object, anchored to a specific start date (not "now") — the
 * admin picks the start date when creating a batch. Runs for `weeks` occurrences
 * (default 4, i.e. ~1 month) of each weekly slot.
 *
 * Slots may carry their own `teacherId` (multi-teacher batches assign a teacher
 * per weekly slot) and `subject` — both fall back to the batch-level teacher /
 * plain batch name when absent, so legacy single-teacher availability shapes
 * keep working unchanged.
 */
async function generateBatchSchedule(
  availObj: Record<string, any>,
  batchId: string,
  teacherId: string,
  batchName: string,
  startDate: Date,
  // The batch's real end date now bounds how many weekly occurrences get
  // generated — a same-day start/end used to still produce 4 weeks of
  // classes regardless, because this used to be a flat week-count
  // (`bundleId ? 4 : 1`) that never looked at endDate at all. Falls back to
  // the old 4-week default only when a caller genuinely has no endDate
  // (shouldn't happen post the endDate-everywhere fix, but stay safe).
  endDate: Date | null = null,
  recordingEnabled: boolean = true,
  recordingExpiryDays: number = 28,
  parentsCanJoin: boolean = false,
  studentCamEnabled: boolean = true,
  studentMicEnabled: boolean = true,
  studentScreenshareEnabled: boolean = true,
  recordingMode: 'livekit' | 'client' = 'client',
  whiteboardMode: 'whiteboard' | 'screenshare' = 'screenshare',
) {
  // Resolve every teacher any slot references (plus the batch default) in one query.
  const slotTeacherIds = new Set<string>([teacherId]);
  for (const settings of Object.values(availObj)) {
    if (!settings?.enabled) continue;
    const slots = (settings.slots && Array.isArray(settings.slots)) ? settings.slots : [];
    for (const s of slots) if (s?.teacherId) slotTeacherIds.add(s.teacherId);
  }
  const teacherRows = await db.select({ id: users.id, name: users.fullName })
    .from(users).where(inArray(users.id, Array.from(slotTeacherIds)));
  const teacherNames = new Map(teacherRows.map((r) => [r.id, r.name]));

  const dayMap: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

  for (const [dayStr, settings] of Object.entries(availObj)) {
    if (!settings.enabled) continue;

    const daySlots = (settings.slots && Array.isArray(settings.slots) && settings.slots.length > 0)
      ? settings.slots
      : (settings.from && settings.to ? [{ from: settings.from, to: settings.to }] : []);

    for (const slot of daySlots) {
      if (!slot.from || !slot.to) continue;

      const slotTeacherId = slot.teacherId || teacherId;
      const slotTeacherName = teacherNames.get(slotTeacherId) || 'Unknown';
      const titleBase = slot.subject ? `${batchName} — ${slot.subject}` : batchName;

      const targetDay = dayMap[dayStr.toLowerCase()];
      if (targetDay === undefined) continue;

      const startIST = new Date(startDate.getTime() + IST_OFFSET_MS);
      let currentDate = new Date(startIST);
      currentDate.setDate(currentDate.getDate() + ((targetDay + 7 - currentDate.getUTCDay()) % 7));

      const [fromH, fromM] = slot.from.split(':').map(Number);
      const [toH, toM] = slot.to.split(':').map(Number);
      let duration = (toH * 60 + toM) - (fromH * 60 + fromM);
      if (duration <= 0) duration += 24 * 60;

      // End-of-day boundary in the same IST-shifted frame `currentDate` uses,
      // so an admin picking "today" as the end date still includes today's
      // class (comparing raw timestamps would exclude it — the date picker
      // gives midnight, which is before any actual class time that day). No
      // endDate at all falls back to the old 4-week default; either way a
      // hard MAX_OCCURRENCES cap below guards against runaway generation.
      const endIST = endDate ? new Date(endDate.getTime() + IST_OFFSET_MS) : null;
      const endBoundaryIST = endIST
        ? new Date(Date.UTC(endIST.getUTCFullYear(), endIST.getUTCMonth(), endIST.getUTCDate(), 23, 59, 59, 999))
        : new Date(startIST.getTime() + 28 * 24 * 60 * 60 * 1000);
      const MAX_OCCURRENCES = 104; // ~2 years, regardless of endDate

      let occurrenceCount = 0;
      while (currentDate <= endBoundaryIST && occurrenceCount < MAX_OCCURRENCES) {
        occurrenceCount++;
        const year = currentDate.getUTCFullYear();
        const month = currentDate.getUTCMonth();
        const day = currentDate.getUTCDate();
        const classDate = new Date(Date.UTC(year, month, day, fromH, fromM, 0, 0) - IST_OFFSET_MS);

        // Idempotency guard — generateBatchSchedule runs again on every batch
        // edit that includes a schedule (even an unchanged one), and the
        // pre-deletion step upstream deliberately skips imminent/completed
        // classes to avoid yanking one out from under someone mid-class.
        // Without this check, re-running always created a fresh duplicate
        // for that same protected slot instead of leaving it alone.
        const existing = await db.select({ id: classes.id }).from(classes)
          .where(and(eq(classes.batchId, batchId), eq(classes.scheduledFor, classDate)))
          .limit(1);
        if (existing.length > 0) {
          currentDate.setDate(currentDate.getDate() + 7);
          continue;
        }

        const newClass = await db.insert(classes).values({
          teacherId: slotTeacherId,
          teacherName: slotTeacherName,
          title: `${titleBase} - ${dayStr.charAt(0).toUpperCase() + dayStr.slice(1)} Class`,
          scheduledFor: classDate,
          duration: duration,
          // Admin directly picks the teacher + schedule when creating a batch — that
          // IS the approval step in this architecture (no separate "teacher proposes a
          // slot, admin approves it" flow exists anymore), so classes are born approved
          // rather than stuck in PENDING with no UI path to ever approve them.
          status: 'APPROVED',
          batchId: batchId,
          recordingEnabled,
          recordingExpiryDays,
          recordingMode,
          whiteboardMode,
          parentsCanJoin,
          studentCamEnabled,
          studentMicEnabled,
          studentScreenshareEnabled,
        }).returning();

        await db.insert(timetables).values({
          batchId: batchId,
          scheduledDate: classDate,
          dayOfWeek: dayStr,
          startTime: slot.from,
          endTime: slot.to,
          allocatedDurationMinutes: duration,
          classId: newClass[0].id
        });

        currentDate.setDate(currentDate.getDate() + 7);
      }
    }
  }
}

// Normalizes the two teacher shapes the batch endpoints accept — new multi-teacher
// `teacherIds: string[]` with the legacy single `teacherId` as fallback. First
// entry is the batch's primary teacher (the `batches.teacherId` column).
function resolveTeacherIds(body: any): string[] {
  if (Array.isArray(body.teacherIds) && body.teacherIds.length > 0) {
    return Array.from(new Set(body.teacherIds.filter((t: any) => typeof t === 'string' && t)));
  }
  return body.teacherId ? [body.teacherId] : [];
}

// Flattens a per-subject schedule (Record<subject, Record<day, {enabled, slots}>>)
// into the single Record<day, {enabled, slots}> shape `batches.availability` stores,
// stamping each slot with its subject (and keeping any per-slot teacherId).
function mergeSubjectSchedule(subjectSchedule: Record<string, any>): Record<string, any> {
  const merged: Record<string, any> = {};
  for (const [subject, dayMap] of Object.entries(subjectSchedule || {})) {
    if (!dayMap || typeof dayMap !== 'object') continue;
    for (const [day, val] of Object.entries(dayMap as Record<string, any>)) {
      if (!val?.enabled) continue;
      const slots = (val.slots || (val.from && val.to ? [{ from: val.from, to: val.to, teacherId: val.teacherId }] : []))
        .filter((s: any) => s?.from && s?.to)
        .map((s: any) => ({ from: s.from, to: s.to, subject, ...(s.teacherId ? { teacherId: s.teacherId } : {}) }));
      if (slots.length === 0) continue;
      if (!merged[day]) merged[day] = { enabled: true, slots: [] };
      merged[day].slots.push(...slots);
    }
  }
  return merged;
}

// Every teacher a schedule's slots reference — used to validate slot assignments
// point at real teachers before generating classes.
function collectSlotTeacherIds(availObj: Record<string, any>): string[] {
  const ids = new Set<string>();
  for (const settings of Object.values(availObj || {})) {
    if (!(settings as any)?.enabled) continue;
    for (const s of ((settings as any).slots || [])) if (s?.teacherId) ids.add(s.teacherId);
  }
  return Array.from(ids);
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Draft-batch approval (auto-pooled bundle-purchase batches from the
// course-selection flow — see purchaseBundle above)
// ──────────────────────────────────────────────────────────────────────────────

/**
 * Finalizes an auto-pooled draft batch: admin gives it a real name, confirms or
 * replaces the auto-picked teacher, adjusts the pooled student list, and — the
 * part that didn't exist before this batch ever had a real schedule — picks the
 * actual weekday+time slots per subject (a multi-subject bundle can teach Math on
 * different days than Science). Classes/timetables are only generated here, on
 * approval — never at purchase time, since there's no schedule to generate yet.
 */
export async function approveBatch({ params, body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const { name, description, studentIds, subjectSchedule, startDate, endDate } = body;
    const teacherIds = resolveTeacherIds(body);
    const primaryTeacherId = teacherIds[0];

    const existingRows = await db.select().from(batches).where(eq(batches.id, params.id)).limit(1);
    if (existingRows.length === 0) { set.status = 404; return { success: false, error: 'Batch not found.' }; }
    const existing = existingRows[0];
    if (existing.approved) {
      set.status = 409; return { success: false, error: 'This batch is already approved.' };
    }

    if (!name || !primaryTeacherId || !startDate) {
      set.status = 400; return { success: false, error: 'name, at least one teacher and startDate are required.' };
    }
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      set.status = 400; return { success: false, error: 'At least one student must be allocated to the batch.' };
    }
    // Object.keys(subjectSchedule).length check alone isn't enough — the frontend
    // always sends an entry per bundle subject regardless of whether the admin
    // actually toggled any day on, so an all-disabled schedule was passing this
    // check and silently approving a batch with zero classes ever generated.
    // Require at least one subject to have at least one real enabled slot.
    const hasAnyRealSlot = subjectSchedule && typeof subjectSchedule === 'object' &&
      Object.values(subjectSchedule).some((dayMap: any) =>
        dayMap && typeof dayMap === 'object' &&
        Object.values(dayMap).some((day: any) => {
          if (!day?.enabled) return false;
          const slots = day.slots || (day.from && day.to ? [{ from: day.from, to: day.to }] : []);
          return Array.isArray(slots) && slots.some((s: any) => s?.from && s?.to);
        }),
      );
    if (!hasAnyRealSlot) {
      set.status = 400;
      return { success: false, error: 'Select at least one weekday and time slot for at least one subject before approving.' };
    }

    const mergedAvailability = mergeSubjectSchedule(subjectSchedule);
    const allTeacherIds = Array.from(new Set([...teacherIds, ...collectSlotTeacherIds(mergedAvailability)]));
    const teacherRows = await db.select({ id: teachers.id }).from(teachers).where(inArray(teachers.id, allTeacherIds));
    if (teacherRows.length !== allTeacherIds.length) { set.status = 404; return { success: false, error: 'One or more teachers not found.' }; }

    const parsedStartDate = new Date(startDate);
    if (isNaN(parsedStartDate.getTime())) { set.status = 400; return { success: false, error: 'Invalid startDate.' }; }
    // Same convention as createManualBatch — drives both withdraw-eligibility
    // and generateBatchSchedule's occurrence count, but a demo batch (no
    // bundleId) genuinely has no end date: it's a single one-off class, the
    // ApproveBatchModal UI never shows this field for one, so `endDate` stays
    // null rather than storing a same-day value that isn't real data.
    // scheduleEndDate below is the separate, ephemeral value actually handed
    // to generateBatchSchedule so a demo still generates exactly one class.
    let parsedEndDate: Date | null;
    if (endDate) {
      parsedEndDate = new Date(endDate);
      if (isNaN(parsedEndDate.getTime())) { set.status = 400; return { success: false, error: 'Invalid endDate.' }; }
    } else {
      parsedEndDate = existing.endDate ?? (existing.bundleId
        ? new Date(parsedStartDate.getTime() + 27 * 24 * 60 * 60 * 1000)
        : null);
    }
    const scheduleEndDate = parsedEndDate ?? parsedStartDate;

    const [batch] = await db.update(batches)
      .set({
        name,
        description: description !== undefined ? (description || null) : existing.description,
        teacherId: primaryTeacherId,
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        // Persist the finalized schedule (with per-slot subject/teacher) — draft
        // batches were born with '{}' at purchase time, and the edit flow reads
        // this back to prefill its slot list.
        availability: JSON.stringify(mergedAvailability),
        approved: true,
        updatedAt: new Date(),
      })
      .where(eq(batches.id, params.id))
      .returning();

    // Reconcile pooled students against the admin's final list — add missing,
    // remove dropped. Payment rows are left as-is either way (refunds/adjustments
    // for a removed student are a manual admin action outside this endpoint).
    const currentStudentRows = await db.select({ studentId: batchStudents.studentId })
      .from(batchStudents).where(eq(batchStudents.batchId, batch.id));
    const currentStudentIds = new Set(currentStudentRows.map((r) => r.studentId));
    const finalStudentIds = new Set<string>(studentIds);

    for (const studentId of finalStudentIds) {
      if (!currentStudentIds.has(studentId)) {
        await db.insert(batchStudents).values({ batchId: batch.id, studentId }).onConflictDoNothing();
      }
    }
    for (const studentId of currentStudentIds) {
      if (!finalStudentIds.has(studentId)) {
        await db.delete(batchStudents).where(and(eq(batchStudents.batchId, batch.id), eq(batchStudents.studentId, studentId)));
      }
    }

    try {
      // Single pass over the merged schedule — each slot carries its subject (for
      // the class title) and optionally its own teacher.
      await generateBatchSchedule(mergedAvailability, batch.id, primaryTeacherId, name, parsedStartDate, scheduleEndDate, batch.recordingEnabled, batch.recordingExpiryDays, batch.parentsCanJoin, batch.studentCamEnabled, batch.studentMicEnabled, batch.studentScreenshareEnabled, batch.recordingMode, batch.whiteboardMode);
    } catch (e) {
      console.warn('[Schedule Gen] Failed to generate schedule for approved batch:', e);
    }

    const isRenewal = !!batch.renewedFromBatchId;
    if (isRenewal) {
      try {
        await db.update(batches).set({ renewalStatus: 'approved', updatedAt: new Date() }).where(eq(batches.id, batch.renewedFromBatchId!));
      } catch (e) { console.warn('[Renewal] Failed to mark original batch as renewed:', e); }
    }

    try {
      await createBulkNotifications(Array.from(finalStudentIds), {
        category: 'ENROLLMENT',
        type: isRenewal ? 'RENEWAL_APPROVED' : 'BATCH_APPROVED',
        title: isRenewal ? 'Your renewal is confirmed!' : 'Your batch is confirmed!',
        message: isRenewal
          ? `Your renewal of "${name}" has been approved — check your schedule for class timings.`
          : `"${name}" has been approved — check your schedule for class timings.`,
        metadata: { batchId: batch.id },
        email: true,
      });
      for (const tid of allTeacherIds) {
        await createNotification({
          userId: tid,
          category: 'ENROLLMENT',
          type: isRenewal ? 'RENEWAL_BATCH_CREATED' : 'NEW_BATCH_CREATED',
          title: isRenewal ? 'Renewal batch approved' : 'New batch approved',
          message: batchAssignedToTeacher(name, finalStudentIds.size),
          metadata: { batchId: batch.id },
          email: true,
        });
      }
    } catch (e) { console.warn('[Notify] Failed to send batch-approval notifications:', e); }

    try {
      await invalidateCachePattern('schedule:*');
    } catch (e) { console.warn('[Redis] Failed to invalidate cache:', e); }

    return { success: true, batch: serializeBatch(batch, finalStudentIds.size) };
  } catch (err: any) {
    console.error('approveBatch Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Admin: decline a pending-approval (auto-pooled bundle-purchase) batch.
// Unlike deleteBatchesAdmin's soft-delete, this is meant to stay visible as
// an audit trail of declined purchases (see isRejected/rejectedAt schema
// comment) — only valid while the batch is still unapproved.
export async function rejectBatch({ params, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const existingRows = await db.select().from(batches).where(eq(batches.id, params.id)).limit(1);
    if (existingRows.length === 0) { set.status = 404; return { success: false, error: 'Batch not found.' }; }
    const existing = existingRows[0];
    if (existing.approved) {
      set.status = 409; return { success: false, error: 'This batch is already approved and cannot be rejected.' };
    }
    if (existing.isRejected) {
      set.status = 409; return { success: false, error: 'This batch is already rejected.' };
    }

    const [batch] = await db.update(batches)
      .set({ isRejected: true, rejectedAt: new Date(), updatedAt: new Date() })
      .where(eq(batches.id, params.id))
      .returning();

    const isRenewal = !!batch.renewedFromBatchId;
    if (isRenewal) {
      // Reset (not "rejected") — lets the student simply hit Renew again
      // rather than getting permanently stuck, since the underlying
      // completed batch itself is still perfectly renewable.
      try {
        await db.update(batches).set({ renewalStatus: 'none', updatedAt: new Date() }).where(eq(batches.id, batch.renewedFromBatchId!));
      } catch (e) { console.warn('[Renewal] Failed to reset original batch renewal status:', e); }
    }

    try {
      const purchaserRows = await db.select({ studentId: studentRequests.studentId })
        .from(studentRequests)
        .where(eq(studentRequests.assignedBatchId, batch.id));
      const purchaserIds = Array.from(new Set(purchaserRows.map((r) => r.studentId)));
      if (purchaserIds.length > 0) {
        await createBulkNotifications(purchaserIds, {
          category: 'ENROLLMENT',
          type: isRenewal ? 'RENEWAL_REJECTED' : 'BATCH_REJECTED',
          title: isRenewal ? 'Update on your renewal request' : 'Update on your batch request',
          message: isRenewal
            ? `Your renewal of "${batch.name}" could not be scheduled. Our team will reach out about next steps — you can also try renewing again.`
            : `"${batch.name}" could not be scheduled. Our team will reach out about next steps.`,
          metadata: { batchId: batch.id },
          email: true,
        });
      }
    } catch (e) { console.warn('[Notify] Failed to send batch-rejection notifications:', e); }

    return { success: true, batch: serializeBatch(batch, 0) };
  } catch (err: any) {
    console.error('rejectBatch Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Manual batch creation (teacher + schedule + student allocation, all in one)
// ──────────────────────────────────────────────────────────────────────────────

export async function createManualBatch({ body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const { bundleId, subjects, grade, name, description, availability, maxStudents, startDate, endDate, studentIds, requestId, parentsCanJoin, studentCamEnabled, studentMicEnabled, studentScreenshareEnabled, recordingMode: requestedRecordingMode, whiteboardMode: requestedWhiteboardMode } = body;
    if (requestedRecordingMode !== undefined && !['livekit', 'client'].includes(requestedRecordingMode)) {
      set.status = 400;
      return { success: false, error: "recordingMode must be 'livekit' or 'client'." };
    }
    if (requestedWhiteboardMode !== undefined && !['whiteboard', 'screenshare'].includes(requestedWhiteboardMode)) {
      set.status = 400;
      return { success: false, error: "whiteboardMode must be 'whiteboard' or 'screenshare'." };
    }
    const teacherIds = resolveTeacherIds(body);
    const primaryTeacherId = teacherIds[0];

    if (!primaryTeacherId || !name || !startDate) {
      set.status = 400;
      return { success: false, error: 'at least one teacher, name and startDate are required.' };
    }
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      set.status = 400;
      return { success: false, error: 'At least one student must be allocated to the batch.' };
    }

    const availabilityObj = availability || {};

    const allTeacherIds = Array.from(new Set([...teacherIds, ...collectSlotTeacherIds(availabilityObj)]));
    const teacherRows = await db.select({ id: teachers.id }).from(teachers).where(inArray(teachers.id, allTeacherIds));
    if (teacherRows.length !== allTeacherIds.length) {
      set.status = 404; return { success: false, error: 'One or more teachers not found.' };
    }

    const parsedStartDate = new Date(startDate);
    if (isNaN(parsedStartDate.getTime())) {
      set.status = 400; return { success: false, error: 'Invalid startDate.' };
    }
    // Drives BOTH the teacher's withdraw-eligibility countdown (see
    // getTeacherPaymentEligibility) and how many weekly occurrences
    // generateBatchSchedule below actually creates. A demo batch (no
    // bundleId) genuinely has no end date -- it's a single one-off class,
    // there's nothing to count down to, and the UI never shows this field
    // for one -- so `batches.endDate` stays null for demo rather than
    // storing a same-day value that isn't real data. scheduleEndDate below
    // is the separate, ephemeral value actually handed to
    // generateBatchSchedule so a demo still correctly generates exactly one
    // class; it's never persisted.
    const parsedEndDate = endDate
      ? new Date(endDate)
      : bundleId
        ? new Date(parsedStartDate.getTime() + 27 * 24 * 60 * 60 * 1000)
        : null;
    const scheduleEndDate = parsedEndDate ?? parsedStartDate;

    // Two paths: bundleId present -> paid batch, subjects/grades/price all come from
    // the bundle (which may cover several subjects at once). bundleId absent -> free
    // demo batch, subject/grade come straight from the demo request, no payment rows.
    let batchSubjects: string[];
    let batchGrades: string[];
    let monthlyPrice: number | null = null;
    // Bundle-backed batches inherit the bundle's recording policy at creation
    // time (see the schema comment on bundles.recordingEnabled) — bundleless
    // demo batches have nothing to inherit from, so keep the platform default.
    let recordingEnabled = true;
    let recordingExpiryDays = 28;
    // Same inheritance shape as recordingEnabled above, plus an explicit
    // per-creation override: the admin UI pre-fills its Recording Mode field
    // from the bundle's template value but submits whatever the admin actually
    // left selected, so an explicit body.recordingMode always wins over the
    // bundle's value when present.
    let recordingMode: 'livekit' | 'client' = 'client';
    // Same inheritance shape as recordingMode above.
    let whiteboardMode: 'whiteboard' | 'screenshare' = 'screenshare';

    if (bundleId) {
      const bundleRows = await db.select().from(bundles).where(eq(bundles.id, bundleId)).limit(1);
      if (bundleRows.length === 0) {
        set.status = 404; return { success: false, error: 'Bundle not found.' };
      }
      const bundle = bundleRows[0];
      batchSubjects = JSON.parse(bundle.subjects || '[]');
      batchGrades = JSON.parse(bundle.grades || '[]');
      monthlyPrice = bundle.monthlyPrice;
      recordingEnabled = bundle.recordingEnabled;
      recordingExpiryDays = bundle.recordingExpiryDays;
      recordingMode = bundle.recordingMode;
      whiteboardMode = bundle.whiteboardMode;
    } else {
      if (!Array.isArray(subjects) || subjects.length === 0 || !grade) {
        set.status = 400;
        return { success: false, error: 'subjects (at least one) and grade are required for a bundle-less (demo) batch.' };
      }
      batchSubjects = subjects;
      batchGrades = [grade];
    }

    if (requestedRecordingMode !== undefined) recordingMode = requestedRecordingMode;
    if (requestedWhiteboardMode !== undefined) whiteboardMode = requestedWhiteboardMode;

    const [batch] = await db.insert(batches).values({
      teacherId: primaryTeacherId,
      bundleId: bundleId || null,
      subject: batchSubjects.join(', '),
      grade: batchGrades.join(', '),
      name,
      description: description || null,
      availability: JSON.stringify(availabilityObj),
      monthlyPrice,
      maxStudents: maxStudents || 15,
      startDate: parsedStartDate,
      endDate: parsedEndDate,
      recordingEnabled,
      recordingExpiryDays,
      recordingMode,
      whiteboardMode,
      parentsCanJoin: !!parentsCanJoin,
      studentCamEnabled: studentCamEnabled !== undefined ? !!studentCamEnabled : true,
      studentMicEnabled: studentMicEnabled !== undefined ? !!studentMicEnabled : true,
      studentScreenshareEnabled: studentScreenshareEnabled !== undefined ? !!studentScreenshareEnabled : true,
    }).returning();

    for (const studentId of studentIds) {
      const slotRows = await db.select().from(studentSubjectSlots)
        .where(and(eq(studentSubjectSlots.studentId, studentId), inArray(studentSubjectSlots.subject, batchSubjects)))
        .limit(1);
      const studentSlotId = slotRows[0]?.id || null;

      try {
        await db.insert(batchStudents).values({ batchId: batch.id, studentId, studentSlotId }).onConflictDoNothing();
      } catch (e) {
        console.warn('Failed to add student to batch:', studentId, e);
      }

      // Only paid (bundle-backed) batches get a payment row — demo batches are free
      // and the join-room payment gate skips any batch with no bundleId.
      if (bundleId && monthlyPrice) {
        try {
          await db.insert(payments).values({ batchId: batch.id, studentId, amount: monthlyPrice }).onConflictDoNothing();
        } catch (e) {
          console.warn('Failed to create payment record for student:', studentId, e);
        }
      }

    }

    // Only link/flip the one specific request this batch was created from (when the
    // admin picked it from the request dropdown) — never a blanket update across all
    // of a student's requests, since a student can have several independent requests
    // and only one of them was actually fulfilled by this batch.
    if (requestId) {
      await db.update(studentRequests)
        .set({ status: 'assigned', assignedBatchId: batch.id, updatedAt: new Date() })
        .where(eq(studentRequests.id, requestId));
    }

    try {
      // Demo batches are a single one-off class; bundle-backed batches recur weekly for a month.
      await generateBatchSchedule(availabilityObj, batch.id, primaryTeacherId, name, parsedStartDate, scheduleEndDate, batch.recordingEnabled, batch.recordingExpiryDays, batch.parentsCanJoin, batch.studentCamEnabled, batch.studentMicEnabled, batch.studentScreenshareEnabled, batch.recordingMode, batch.whiteboardMode);
    } catch (e) {
      console.warn('[Schedule Gen] Failed to generate schedule for new batch:', e);
    }

    try {
      await createBulkNotifications(studentIds, {
        category: 'ENROLLMENT',
        type: 'BATCH_ASSIGNED',
        title: "You've been added to a batch!",
        message: batchAssignedToStudent(name, batchSubjects, batchGrades),
        metadata: { batchId: batch.id },
        email: true,
      });
      for (const tid of allTeacherIds) {
        await createNotification({
          userId: tid,
          category: 'ENROLLMENT',
          type: 'NEW_BATCH_CREATED',
          title: 'New batch created',
          message: newBatchCreatedForTeacher(name, studentIds.length),
          metadata: { batchId: batch.id },
          email: true,
        });
      }
    } catch (e) {
      console.warn('[Notify] Failed to send batch-creation notifications:', e);
    }

    try {
      await invalidateCachePattern('schedule:*');
    } catch (e) {
      console.warn('[Redis] Failed to invalidate cache:', e);
    }

    return { success: true, batch: serializeBatch(batch, studentIds.length) };
  } catch (err: any) {
    console.error('createManualBatch Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Edit an existing batch (name/capacity/teachers/students/schedule).
// Editing the schedule or teachers wipes this batch's FUTURE classes and
// regenerates them — past classes (already taught, possibly recorded) are
// never touched.
// ──────────────────────────────────────────────────────────────────────────────

export async function editBatch({ params, body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const { name, description, maxStudents, startDate, endDate, studentIds, schedule, parentsCanJoin, studentCamEnabled, studentMicEnabled, studentScreenshareEnabled, recordingEnabled, recordingMode, whiteboardMode } = body;
    if (recordingMode !== undefined && !['livekit', 'client'].includes(recordingMode)) {
      set.status = 400;
      return { success: false, error: "recordingMode must be 'livekit' or 'client'." };
    }
    if (whiteboardMode !== undefined && !['whiteboard', 'screenshare'].includes(whiteboardMode)) {
      set.status = 400;
      return { success: false, error: "whiteboardMode must be 'whiteboard' or 'screenshare'." };
    }
    const teacherIds = resolveTeacherIds(body);
    const primaryTeacherId = teacherIds[0];

    const existingRows = await db.select().from(batches).where(eq(batches.id, params.id)).limit(1);
    if (existingRows.length === 0) { set.status = 404; return { success: false, error: 'Batch not found.' }; }
    const existing = existingRows[0];

    if (!name || !primaryTeacherId) {
      set.status = 400; return { success: false, error: 'name and at least one teacher are required.' };
    }
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      set.status = 400; return { success: false, error: 'At least one student must remain in the batch.' };
    }

    const scheduleObj = schedule && typeof schedule === 'object' ? schedule : null;
    const allTeacherIds = Array.from(new Set([...teacherIds, ...collectSlotTeacherIds(scheduleObj || {})]));
    const teacherRows = await db.select({ id: teachers.id }).from(teachers).where(inArray(teachers.id, allTeacherIds));
    if (teacherRows.length !== allTeacherIds.length) {
      set.status = 404; return { success: false, error: 'One or more teachers not found.' };
    }

    const parsedStartDate = startDate ? new Date(startDate) : existing.startDate;
    if (parsedStartDate && isNaN(parsedStartDate.getTime())) {
      set.status = 400; return { success: false, error: 'Invalid startDate.' };
    }
    const parsedEndDate = endDate ? new Date(endDate) : existing.endDate;
    if (parsedEndDate && isNaN(parsedEndDate.getTime())) {
      set.status = 400; return { success: false, error: 'Invalid endDate.' };
    }

    const [batch] = await db.update(batches)
      .set({
        name,
        description: description !== undefined ? (description || null) : existing.description,
        teacherId: primaryTeacherId,
        maxStudents: maxStudents || existing.maxStudents,
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        ...(scheduleObj ? { availability: JSON.stringify(scheduleObj) } : {}),
        ...(parentsCanJoin !== undefined ? { parentsCanJoin: !!parentsCanJoin } : {}),
        ...(studentCamEnabled !== undefined ? { studentCamEnabled: !!studentCamEnabled } : {}),
        ...(studentMicEnabled !== undefined ? { studentMicEnabled: !!studentMicEnabled } : {}),
        ...(studentScreenshareEnabled !== undefined ? { studentScreenshareEnabled: !!studentScreenshareEnabled } : {}),
        // Only affects classes scheduled from here on (see the schema
        // comment on batches.recordingEnabled / bundles.recordingEnabled) —
        // classes.recordingEnabled is what record/cleanup actually reads,
        // copied at schedule-generation time, never live from the batch.
        ...(recordingEnabled !== undefined ? { recordingEnabled: !!recordingEnabled } : {}),
        // Same deal as recordingEnabled above — independently editable per batch
        // any time, never re-read from the source bundle after creation.
        ...(recordingMode !== undefined ? { recordingMode } : {}),
        ...(whiteboardMode !== undefined ? { whiteboardMode } : {}),
        updatedAt: new Date(),
      })
      .where(eq(batches.id, params.id))
      .returning();

    // Reconcile the student roster — add missing, remove dropped. Payment rows
    // are left as-is (refunds/adjustments are a manual admin action).
    const currentStudentRows = await db.select({ studentId: batchStudents.studentId })
      .from(batchStudents).where(eq(batchStudents.batchId, batch.id));
    const currentStudentIds = new Set(currentStudentRows.map((r) => r.studentId));
    const finalStudentIds = new Set<string>(studentIds);

    for (const studentId of finalStudentIds) {
      if (!currentStudentIds.has(studentId)) {
        await db.insert(batchStudents).values({ batchId: batch.id, studentId }).onConflictDoNothing();
      }
    }
    for (const studentId of currentStudentIds) {
      if (!finalStudentIds.has(studentId)) {
        await db.delete(batchStudents).where(and(eq(batchStudents.batchId, batch.id), eq(batchStudents.studentId, studentId)));
      }
    }

    // Regenerate the forward schedule when one was provided: drop every
    // not-yet-taught class (and its timetable rows) and rebuild from the
    // schedule — with per-slot teacher assignments — anchored at whichever is
    // later, now or the batch start date.
    //
    // Deletion is deliberately conservative: only future classes that are still
    // PENDING/APPROVED and have NO recording assets are regenerated. A class that
    // already ran (COMPLETED), is running right now (ACTIVE), or has recordings
    // attached is never deleted — deleting it would cascade-delete its
    // class_recordings rows and orphan the recording URLs, wiping class history.
    if (scheduleObj) {
      const now = new Date();
      // A class due to start imminently is treated the same as one already
      // running: regenerating it out from under whoever's about to join (or
      // already has) silently deletes the class they're looking at/in — the
      // student/teacher just see it vanish, or the classroom 404s if they'd
      // already opened it. Confirmed in prod: an admin batch-edit at
      // 08:06:20 deleted+recreated a class scheduled for 08:08:00 (2 minutes
      // away, still PENDING/APPROVED with no recording yet since nobody had
      // joined), replacing its ID out from under both participants.
      const IMMINENT_BUFFER_MS = 30 * 60 * 1000;
      const cutoff = new Date(now.getTime() + IMMINENT_BUFFER_MS);
      try {
        const futureClasses = await db.select({ id: classes.id, status: classes.status, recordingUrl: classes.recordingUrl })
          .from(classes)
          .where(and(eq(classes.batchId, batch.id), gte(classes.scheduledFor, cutoff)));
        const futureIds = futureClasses.map((c) => c.id);
        const recordedRows = futureIds.length > 0
          ? await db.select({ classId: classRecordings.classId }).from(classRecordings).where(inArray(classRecordings.classId, futureIds))
          : [];
        const recordedSet = new Set(recordedRows.map((r) => r.classId));
        const deletableIds = futureClasses
          .filter((c) => (c.status === 'PENDING' || c.status === 'APPROVED') && !c.recordingUrl && !recordedSet.has(c.id))
          .map((c) => c.id);

        if (deletableIds.length > 0) {
          await db.delete(timetables).where(inArray(timetables.classId, deletableIds));
          await db.delete(classes).where(inArray(classes.id, deletableIds));
        }
        // Future timetable rows that never got a class linked have nothing to protect.
        await db.delete(timetables).where(and(
          eq(timetables.batchId, batch.id),
          gte(timetables.scheduledDate, cutoff),
          isNull(timetables.classId),
        ));

        const anchor = parsedStartDate && parsedStartDate > cutoff ? parsedStartDate : cutoff;
        // A demo batch (no bundleId) has no real endDate stored — see
        // approveBatch/createManualBatch's identical reasoning. Falls back to
        // the batch's own startDate (not `anchor`, which can be "now"/cutoff,
        // an unrelated moving target) so a demo still generates exactly its
        // one intended class.
        const scheduleEndDate = batch.endDate ?? batch.startDate ?? anchor;
        await generateBatchSchedule(scheduleObj, batch.id, primaryTeacherId, name, anchor, scheduleEndDate, batch.recordingEnabled, batch.recordingExpiryDays, batch.parentsCanJoin, batch.studentCamEnabled, batch.studentMicEnabled, batch.studentScreenshareEnabled, batch.recordingMode, batch.whiteboardMode);
      } catch (e) {
        console.warn('[Schedule Gen] Failed to regenerate schedule for edited batch:', e);
      }
    }

    // whiteboardMode is otherwise only picked up by classes generated after
    // this edit (new schedule regen above, or the next renewal). An admin
    // toggling it on an existing batch expects it to also apply to that
    // batch's not-yet-started classes right away -- so propagate it
    // directly, but only onto classes that haven't started yet (scheduledFor
    // in the future). Past/ongoing classes keep whatever mode they actually
    // ran under, since that's the historical record whiteboard replay reads.
    if (whiteboardMode !== undefined) {
      try {
        await db.update(classes)
          .set({ whiteboardMode })
          .where(and(eq(classes.batchId, batch.id), gt(classes.scheduledFor, new Date())));
      } catch (e) {
        console.warn('[Batch Edit] Failed to propagate whiteboardMode to future classes:', e);
      }
    }

    try {
      await createBulkNotifications(Array.from(finalStudentIds), {
        category: 'ENROLLMENT',
        type: 'BATCH_UPDATED',
        title: 'Your batch was updated',
        message: batchUpdatedForStudent(name),
        metadata: { batchId: batch.id },
        email: true,
      });
      for (const tid of allTeacherIds) {
        await createNotification({
          userId: tid,
          category: 'ENROLLMENT',
          type: 'BATCH_UPDATED',
          title: 'Batch updated',
          message: batchUpdatedForTeacher(name, finalStudentIds.size),
          metadata: { batchId: batch.id },
          email: true,
        });
      }
    } catch (e) { console.warn('[Notify] Failed to send batch-update notifications:', e); }

    try {
      await invalidateCachePattern('schedule:*');
    } catch (e) { console.warn('[Redis] Failed to invalidate cache:', e); }

    return { success: true, batch: serializeBatch(batch, finalStudentIds.size) };
  } catch (err: any) {
    console.error('editBatch Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Cross-teacher schedule viewer (least-priority ask: "show all the
// timetable schedules going on with filters" — a single filterable list rather
// than the full list/calendar/today view split host/learn have per-teacher).
// ──────────────────────────────────────────────────────────────────────────────

export async function getAdminSchedule({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select({
      id: classes.id,
      title: classes.title,
      scheduledFor: classes.scheduledFor,
      duration: classes.duration,
      status: classes.status,
      teacherId: classes.teacherId,
      teacherName: classes.teacherName,
      batchId: classes.batchId,
      batchName: batches.name,
      subject: batches.subject,
      grade: batches.grade,
      availability: batches.availability,
      isEvaluation: classes.isEvaluation,
    })
      .from(classes)
      .leftJoin(batches, eq(classes.batchId, batches.id))
      .orderBy(desc(classes.scheduledFor));

    // batches.subject for a multi-subject bundle is the joined list ("Math, Science");
    // the availability slot matching this class's IST day+start time carries the
    // subject actually allocated for that day. Prefer it when it resolves.
    const IST_OFFSET = 5.5 * 60 * 60 * 1000;
    const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const withSlotSubject = rows.map(({ availability, ...r }) => {
      let subject = r.subject;
      if (availability && r.scheduledFor) {
        try {
          const ist = new Date(new Date(r.scheduledFor).getTime() + IST_OFFSET);
          const day = JSON.parse(availability)?.[DAY_NAMES[ist.getUTCDay()]];
          const t = `${String(ist.getUTCHours()).padStart(2, '0')}:${String(ist.getUTCMinutes()).padStart(2, '0')}`;
          const slot = day?.enabled && Array.isArray(day.slots)
            ? day.slots.find((s: any) => String(s?.from || '').substring(0, 5) === t)
            : null;
          if (slot?.subject) subject = slot.subject;
        } catch { /* malformed availability JSON — keep batch-level subject */ }
      }
      return { ...r, subject };
    });

    let result = withSlotSubject;
    if (query?.teacherId) result = result.filter((r) => r.teacherId === query.teacherId);
    if (query?.batchId) result = result.filter((r) => r.batchId === query.batchId);
    if (query?.status && query.status !== 'ALL') result = result.filter((r) => r.status === query.status);

    return { success: true, classes: result };
  } catch (err: any) {
    console.error('getAdminSchedule Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: per-class timetable inspection + editing
// ──────────────────────────────────────────────────────────────────────────────

// Full produced timetable of one batch — every generated class occurrence with
// enough state for the edit UI to know which rows are still safely editable.
export async function getBatchTimetableAdmin({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select({
      timetableId: timetables.id,
      classId: classes.id,
      title: classes.title,
      scheduledDate: timetables.scheduledDate,
      dayOfWeek: timetables.dayOfWeek,
      startTime: timetables.startTime,
      endTime: timetables.endTime,
      timetableStatus: timetables.status,
      classStatus: classes.status,
      teacherId: classes.teacherId,
      teacherName: classes.teacherName,
      agenda: timetables.agenda,
      recordingUrl: classes.recordingUrl,
    })
      .from(timetables)
      .leftJoin(classes, eq(timetables.classId, classes.id))
      .where(eq(timetables.batchId, params.id))
      .orderBy(timetables.scheduledDate, timetables.startTime);

    const classIds = rows.map((r) => r.classId).filter(Boolean) as string[];
    const recordingRows = classIds.length > 0
      ? await db.select({ classId: classRecordings.classId }).from(classRecordings).where(inArray(classRecordings.classId, classIds))
      : [];
    const recordedSet = new Set(recordingRows.map((r) => r.classId));

    const entries = rows.map((r) => {
      const hasRecording = !!r.recordingUrl || (r.classId ? recordedSet.has(r.classId) : false);
      return {
        timetableId: r.timetableId,
        classId: r.classId,
        title: r.title,
        scheduledDate: r.scheduledDate,
        dayOfWeek: r.dayOfWeek,
        startTime: r.startTime,
        endTime: r.endTime,
        status: r.classStatus || r.timetableStatus,
        teacherId: r.teacherId,
        teacherName: r.teacherName,
        agenda: r.agenda,
        hasRecording,
        // History (already ran / running / has assets) is locked to protect
        // recordings and attendance — only notes can change on those rows.
        editable: !hasRecording && r.classStatus !== 'COMPLETED' && r.classStatus !== 'ACTIVE',
      };
    });

    return { success: true, timetable: entries };
  } catch (err: any) {
    console.error('getBatchTimetableAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Edit one produced class occurrence (admin): reschedule date/time, reassign the
// teacher, or update title/agenda. A class that already ran, is live right now,
// or has recording assets can only have its title/agenda changed — rescheduling
// or deleting history would detach recordings from the class they belong to.
export async function updateClassAdmin({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const { scheduledDate, startTime, endTime, teacherId, agenda, title } = body || {};

    const classRows = await db.select().from(classes).where(eq(classes.id, params.classId)).limit(1);
    if (classRows.length === 0) { set.status = 404; return { success: false, error: 'Class not found.' }; }
    const cls = classRows[0];

    const ttRows = await db.select().from(timetables).where(eq(timetables.classId, cls.id)).limit(1);
    const tt = ttRows[0] || null;

    const recRows = await db.select({ id: classRecordings.id }).from(classRecordings).where(eq(classRecordings.classId, cls.id)).limit(1);
    const hasRecording = !!cls.recordingUrl || recRows.length > 0;
    const locked = hasRecording || cls.status === 'COMPLETED' || cls.status === 'ACTIVE';

    const wantsReschedule = scheduledDate !== undefined || startTime !== undefined || endTime !== undefined;
    const wantsTeacherChange = teacherId !== undefined && teacherId !== cls.teacherId;

    if (locked && (wantsReschedule || wantsTeacherChange)) {
      set.status = 400;
      return {
        success: false,
        error: cls.status === 'ACTIVE'
          ? 'This class is live right now — it cannot be rescheduled or reassigned.'
          : 'This class already ran (or has recordings attached) — only its title and agenda can be edited, so past recordings stay linked to the correct session.',
      };
    }

    const classUpdate: Record<string, any> = {};
    const ttUpdate: Record<string, any> = {};

    if (title !== undefined && String(title).trim()) classUpdate.title = String(title).trim();
    if (agenda !== undefined) ttUpdate.agenda = agenda || null;

    if (wantsTeacherChange) {
      const teacherRow = await db.select({ id: teachers.id }).from(teachers).where(eq(teachers.id, teacherId)).limit(1);
      if (teacherRow.length === 0) { set.status = 404; return { success: false, error: 'Teacher not found.' }; }
      const nameRow = await db.select({ name: users.fullName }).from(users).where(eq(users.id, teacherId)).limit(1);
      classUpdate.teacherId = teacherId;
      classUpdate.teacherName = nameRow[0]?.name || null;
    }

    if (wantsReschedule) {
      // Same IST anchoring as generateBatchSchedule: scheduledDate is the IST
      // calendar date, startTime/endTime are IST wall-clock "HH:MM" strings.
      const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
      const newStart = String(startTime ?? tt?.startTime ?? '').substring(0, 5);
      const newEnd = String(endTime ?? tt?.endTime ?? '').substring(0, 5);
      if (!/^\d{2}:\d{2}$/.test(newStart) || !/^\d{2}:\d{2}$/.test(newEnd)) {
        set.status = 400; return { success: false, error: 'startTime and endTime must be "HH:MM".' };
      }
      const baseDate = scheduledDate
        ? String(scheduledDate).substring(0, 10)
        : (tt?.scheduledDate ? new Date(new Date(tt.scheduledDate).getTime() + IST_OFFSET_MS).toISOString().substring(0, 10) : null);
      if (!baseDate || !/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) {
        set.status = 400; return { success: false, error: 'scheduledDate must be "YYYY-MM-DD".' };
      }

      const [fromH, fromM] = newStart.split(':').map(Number);
      const [toH, toM] = newEnd.split(':').map(Number);
      let duration = (toH * 60 + toM) - (fromH * 60 + fromM);
      if (duration <= 0) duration += 24 * 60;

      const [y, mo, d] = baseDate.split('-').map(Number);
      const classDate = new Date(Date.UTC(y, mo - 1, d, fromH, fromM, 0, 0) - IST_OFFSET_MS);
      const dayOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date(classDate.getTime() + IST_OFFSET_MS).getUTCDay()];

      classUpdate.scheduledFor = classDate;
      classUpdate.duration = duration;
      ttUpdate.scheduledDate = classDate;
      ttUpdate.dayOfWeek = dayOfWeek;
      ttUpdate.startTime = newStart;
      ttUpdate.endTime = newEnd;
      ttUpdate.allocatedDurationMinutes = duration;
    }

    if (Object.keys(classUpdate).length === 0 && Object.keys(ttUpdate).length === 0) {
      set.status = 400; return { success: false, error: 'Nothing to update.' };
    }

    if (Object.keys(classUpdate).length > 0) {
      await db.update(classes).set(classUpdate).where(eq(classes.id, cls.id));
    }
    if (tt && Object.keys(ttUpdate).length > 0) {
      ttUpdate.updatedAt = new Date();
      await db.update(timetables).set(ttUpdate).where(eq(timetables.id, tt.id));
    }

    try { await invalidateCachePattern('schedule:*'); } catch (e) { console.warn('[Redis] Failed to invalidate cache:', e); }

    // Tell the batch's students when the session actually moved or changed hands.
    if ((wantsReschedule || wantsTeacherChange) && cls.batchId) {
      try {
        const members = await db.select({ id: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, cls.batchId));
        if (members.length > 0) {
          await createBulkNotifications(members.map((m) => m.id), {
            category: 'CLASS',
            type: 'CLASS_UPDATED',
            title: 'Class updated',
            message: classUpdated(classUpdate.title || cls.title, wantsReschedule),
            metadata: { classId: cls.id, batchId: cls.batchId },
            email: true,
          });
        }
      } catch (e) { console.warn('[Notify] Failed to notify students of class update:', e); }
    }

    const updated = await db.select().from(classes).where(eq(classes.id, cls.id)).limit(1);
    return { success: true, class: updated[0] };
  } catch (err: any) {
    console.error('updateClassAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Batches listing
// ──────────────────────────────────────────────────────────────────────────────

// Cheap summary stats for the Batches page header — separate from
// getAllBatches since that's paginated (20/page) and can't answer "how many
// total" questions without fetching everything.
export async function getBatchesStats({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const [approvedBatches, pendingDemoRequests] = await Promise.all([
      db.select({ maxStudents: batches.maxStudents, studentCount: count(batchStudents.studentId) })
        .from(batches)
        .leftJoin(batchStudents, eq(batchStudents.batchId, batches.id))
        .where(and(eq(batches.approved, true), eq(batches.isDeleted, false)))
        .groupBy(batches.id, batches.maxStudents),
      db.select({ id: studentRequests.id })
        .from(studentRequests)
        .where(and(eq(studentRequests.status, 'pending'), eq(studentRequests.requestType, 'demo'))),
    ]);

    const activeBatches = approvedBatches.length;
    const fullBatches = approvedBatches.filter((b) => b.studentCount >= b.maxStudents).length;
    const avgBatchSize = activeBatches > 0
      ? approvedBatches.reduce((sum, b) => sum + b.studentCount, 0) / activeBatches
      : 0;

    return {
      success: true,
      stats: {
        activeBatches,
        pendingDemoRequests: pendingDemoRequests.length,
        avgBatchSize: Math.round(avgBatchSize * 10) / 10,
        fullBatches,
      },
    };
  } catch (err: any) {
    console.error('getBatchesStats Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function getAllBatches({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    // Cursor-free offset pagination — fine here since the list is ordered by
    // createdAt (append-only) and the admin UI's own inserts/deletes are rare
    // and user-driven, so the "item shifts a page" edge case offset paging is
    // normally vulnerable to isn't a real concern for this view.
    const limit = Math.min(Math.max(parseInt(query?.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(query?.offset, 10) || 0, 0);

    // approved=true/false filters to just approved batches or the "Pending
    // Approval" queue of auto-pooled bundle-purchase drafts; omitted = all.
    const approvedFilter = query?.approved === 'true' ? true : query?.approved === 'false' ? false : undefined;

    // status=active (default) hides soft-deleted batches everywhere they'd
    // normally show up; status=deleted is the admin-only "Deleted" tab;
    // status=all shows both (used for search that shouldn't silently miss
    // a deleted record the admin is specifically looking for).
    const statusFilter = query?.status === 'deleted' ? true : query?.status === 'all' ? undefined : false;

    // reviewStatus is the Pending Approval tab's own filter — independent of
    // (and layered on top of) approved/status above. 'pending'/'approved'/
    // 'rejected' each resolve to a combination of the approved/isRejected
    // columns; 'all'/omitted adds no extra condition.
    // 'pending' explicitly excludes renewals (isNull renewedFromBatchId) so
    // the two tabs never show overlapping rows — a renewal-in-flight batch
    // only ever shows up under 'renewal'.
    const reviewStatus = query?.reviewStatus;
    const reviewConditions =
      reviewStatus === 'pending' ? [eq(batches.approved, false), eq(batches.isRejected, false), isNull(batches.renewedFromBatchId)] :
      reviewStatus === 'renewal' ? [eq(batches.approved, false), eq(batches.isRejected, false), isNotNull(batches.renewedFromBatchId)] :
      reviewStatus === 'approved' ? [eq(batches.approved, true)] :
      reviewStatus === 'rejected' ? [eq(batches.isRejected, true)] :
      [];

    // Was 1 + 3*N sequential round trips (count + teacher-name + student-list
    // queries inside a per-batch loop) — with 31 batches that's 94 round trips
    // to a remote pooled Postgres connection, easily blowing past Nginx's
    // upstream read timeout and surfacing as a 502 ("upstream prematurely
    // closed connection") with no error ever reaching this handler's own
    // catch block. Down to 2 queries total per page: one batch+teacher join
    // (paginated), one batch_students+users join scoped to just this page's
    // batch IDs, grouped in memory (student count is just that group's
    // length, no separate COUNT query needed).
    const rows = await db.select({
      batch: batches,
      teacherName: users.fullName,
    })
      .from(batches)
      .leftJoin(users, eq(batches.teacherId, users.id))
      .where(and(
        approvedFilter === undefined ? undefined : eq(batches.approved, approvedFilter),
        statusFilter === undefined ? undefined : eq(batches.isDeleted, statusFilter),
        ...reviewConditions,
      ))
      .orderBy(desc(batches.createdAt))
      .limit(limit)
      .offset(offset);

    const pageBatchIds = rows.map(r => r.batch.id);
    const completionMap = await getBatchCompletionMap(pageBatchIds);
    const allStudents = pageBatchIds.length > 0
      ? await db.select({
          batchId: batchStudents.batchId,
          id: users.id, name: users.fullName, email: users.email,
        })
        .from(batchStudents)
        .innerJoin(users, eq(batchStudents.studentId, users.id))
        .where(inArray(batchStudents.batchId, pageBatchIds))
      : [];

    const studentsByBatch = new Map<string, { id: string; name: string; email: string }[]>();
    for (const s of allStudents) {
      const list = studentsByBatch.get(s.batchId) ?? [];
      list.push({ id: s.id, name: s.name, email: s.email });
      studentsByBatch.set(s.batchId, list);
    }

    // Each purchase's checkout-time preferred time slot (see verifyCheckoutPayment)
    // lives on the studentRequests row, not the batch — a pending/auto-pooled
    // batch can have several purchasers with different preferences, so this is
    // a list per batch, not a single value.
    const preferredTimeSlotsByBatch = new Map<string, string[]>();
    if (pageBatchIds.length > 0) {
      const requestRows = await db.select({ assignedBatchId: studentRequests.assignedBatchId, demoTimeSlot: studentRequests.demoTimeSlot })
        .from(studentRequests)
        .where(and(inArray(studentRequests.assignedBatchId, pageBatchIds), isNotNull(studentRequests.demoTimeSlot)));
      for (const r of requestRows) {
        if (!r.assignedBatchId || !r.demoTimeSlot) continue;
        const list = preferredTimeSlotsByBatch.get(r.assignedBatchId) ?? [];
        list.push(r.demoTimeSlot);
        preferredTimeSlotsByBatch.set(r.assignedBatchId, list);
      }
    }

    // For renewal rows only: the original (completed) batch's own name, so
    // admin's Renewal Requests tab can show "Renewal of: <name>" instead of
    // just a bare bundle name repeated on both rows.
    const originalBatchIds = Array.from(new Set(rows.map((r) => r.batch.renewedFromBatchId).filter((id): id is string => !!id)));
    const originalBatchNames = new Map<string, string>();
    if (originalBatchIds.length > 0) {
      const originalRows = await db.select({ id: batches.id, name: batches.name }).from(batches).where(inArray(batches.id, originalBatchIds));
      for (const o of originalRows) originalBatchNames.set(o.id, o.name);
    }

    const result = rows.map(({ batch: b, teacherName }) => {
      const studentsInBatch = studentsByBatch.get(b.id) ?? [];
      return {
        ...serializeBatch(b, studentsInBatch.length),
        teacherName: teacherName || 'Unknown',
        students: studentsInBatch,
        isCompleted: completionMap.get(b.id) || false,
        preferredTimeSlots: Array.from(new Set(preferredTimeSlotsByBatch.get(b.id) ?? [])),
        renewedFromBatchName: b.renewedFromBatchId ? (originalBatchNames.get(b.renewedFromBatchId) || null) : null,
      };
    });

    return { success: true, batches: result, hasMore: rows.length === limit, nextOffset: offset + rows.length };
  } catch (err: any) {
    console.error('getAllBatches Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Admin-only, bulk: soft-deletes one or more batches (demo or paid, any
// status). Used to hard-delete the batch and everything hanging off it
// (classes, timetables, and via real FK cascade batch_students/payments) —
// which meant "delete a batch" silently destroyed real payment/attendance
// history. Now it just flips `isDeleted`/`deletedAt`: classes, timetables,
// recordings and payments are all left completely untouched. Every normal
// listing (schedule, dashboards, admin's default view) filters isDeleted
// batches out; admin can still see them via the `status=deleted` filter on
// getAllBatches and bring them back with restoreBatchesAdmin below.
export async function deleteBatchesAdmin({ body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const batchIds: string[] = Array.isArray(body?.batchIds) ? body.batchIds : [];
    if (batchIds.length === 0) {
      set.status = 400; return { success: false, error: 'batchIds must be a non-empty array.' };
    }

    await db.update(batches)
      .set({ isDeleted: true, deletedAt: new Date(), updatedAt: new Date() })
      .where(inArray(batches.id, batchIds));

    try { await invalidateCachePattern('schedule:*'); } catch (e) { console.warn('[Admin Batch Delete] Cache invalidation failed:', e); }

    return { success: true, deletedBatchIds: batchIds };
  } catch (err: any) {
    console.error('deleteBatchesAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Admin-only, bulk: undoes deleteBatchesAdmin above.
export async function restoreBatchesAdmin({ body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const batchIds: string[] = Array.isArray(body?.batchIds) ? body.batchIds : [];
    if (batchIds.length === 0) {
      set.status = 400; return { success: false, error: 'batchIds must be a non-empty array.' };
    }

    await db.update(batches)
      .set({ isDeleted: false, deletedAt: null, updatedAt: new Date() })
      .where(inArray(batches.id, batchIds));

    try { await invalidateCachePattern('schedule:*'); } catch (e) { console.warn('[Admin Batch Restore] Cache invalidation failed:', e); }

    return { success: true, restoredBatchIds: batchIds };
  } catch (err: any) {
    console.error('restoreBatchesAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Admin-only, bulk: the real, irreversible delete — only ever reachable from
// the Deleted tab, and only for batches already soft-deleted (a batch has to
// go through deleteBatchesAdmin first). Wipes everything that hangs off the
// batch: classes, timetables, recording assets (S3 objects), and via real FK
// cascade batch_students/payments/etc. `classes.batchId` and
// `timetables.batchId` are plain columns, not real FKs, so their rows would
// otherwise orphan silently.
export async function permanentlyDeleteBatchesAdmin({ body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const batchIds: string[] = Array.isArray(body?.batchIds) ? body.batchIds : [];
    if (batchIds.length === 0) {
      set.status = 400; return { success: false, error: 'batchIds must be a non-empty array.' };
    }

    const targetRows = await db.select({ id: batches.id, isDeleted: batches.isDeleted }).from(batches).where(inArray(batches.id, batchIds));
    const notSoftDeleted = targetRows.filter((b) => !b.isDeleted);
    if (notSoftDeleted.length > 0) {
      set.status = 400;
      return { success: false, error: 'Batches must be soft-deleted first (from the Batches tab) before they can be permanently deleted.' };
    }

    const classRows = await db.select({ id: classes.id, recordingUrl: classes.recordingUrl })
      .from(classes).where(inArray(classes.batchId, batchIds));

    for (const cls of classRows) {
      try {
        const trackRows = await db.select({ url: classRecordings.url }).from(classRecordings).where(eq(classRecordings.classId, cls.id));
        const urls = [...trackRows.map((r) => r.url), ...(cls.recordingUrl ? [cls.recordingUrl] : [])];
        if (urls.length > 0) await deleteClassRecordingAssets(cls.id, urls);
      } catch (e) {
        console.error(`[Admin Batch Permanent Delete] Failed to wipe recording assets for class ${cls.id}:`, e);
      }
    }

    if (classRows.length > 0) {
      await db.delete(classes).where(inArray(classes.id, classRows.map((c) => c.id)));
    }
    await db.delete(timetables).where(inArray(timetables.batchId, batchIds));
    // batch_students, payments (cascade), studentRequests.assignedBatchId /
    // batchChangeRequests.batchId / supportTickets.batchId (set null on
    // delete) are all handled by their own real FK constraints once this
    // final delete runs.
    await db.delete(batches).where(inArray(batches.id, batchIds));

    try { await invalidateCachePattern('schedule:*'); } catch (e) { console.warn('[Admin Batch Permanent Delete] Cache invalidation failed:', e); }

    return { success: true, deletedBatchIds: batchIds, deletedClassCount: classRows.length };
  } catch (err: any) {
    console.error('permanentlyDeleteBatchesAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Batch Change Requests — a student asking to switch size/subject on an
// existing enrollment (distinct from studentRequests, which is for NEW
// demo/bundle requests, not changing one already in progress).
// ──────────────────────────────────────────────────────────────────────────────

// Student explicitly picks both sides of the change: which of their own
// current batches they're leaving (fromBatchId) and which bundle they want
// instead (toBundleId) — replaces the old freeform "type a subject" flow,
// which never actually captured a real target course.
export async function createBatchChangeRequest({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { fromBatchId, toBundleId, preferredSize, reason } = body;

    if (!fromBatchId || !toBundleId || !reason) {
      set.status = 400; return { success: false, error: 'fromBatchId, toBundleId, and reason are required.' };
    }
    const size = preferredSize || 'solo';
    if (!['solo', 'duo', 'squad'].includes(size)) {
      set.status = 400; return { success: false, error: 'preferredSize must be solo, duo, or squad.' };
    }

    const membership = await db.select({ id: batches.id }).from(batches)
      .innerJoin(batchStudents, and(eq(batches.id, batchStudents.batchId), eq(batchStudents.studentId, user.id)))
      .where(eq(batches.id, fromBatchId))
      .limit(1);
    if (membership.length === 0) {
      set.status = 403; return { success: false, error: "You're not enrolled in that batch." };
    }

    const targetBundle = await db.select({ id: bundles.id, name: bundles.name, subjects: bundles.subjects })
      .from(bundles).where(eq(bundles.id, toBundleId)).limit(1);
    if (targetBundle.length === 0) {
      set.status = 404; return { success: false, error: 'Target course not found.' };
    }
    const targetSubjects: string[] = JSON.parse(targetBundle[0].subjects || '[]');

    const [inserted] = await db.insert(batchChangeRequests).values({
      studentId: user.id,
      batchId: fromBatchId,
      toBundleId,
      subject: targetSubjects.join(', ') || targetBundle[0].name,
      preferredSize: size,
      reason,
    }).returning();

    try {
      const adminRows = await db.select({ id: admins.id }).from(admins);
      await createBulkNotifications(adminRows.map(a => a.id), {
        category: 'BATCH',
        type: 'BATCH_CHANGE_REQUESTED',
        title: 'Batch change requested',
        message: batchChangeRequested(user.fullName || user.email, targetBundle[0].name, size),
        metadata: { requestId: inserted.id, studentId: user.id },
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify admins of batch change request:', e);
    }

    return { success: true, request: inserted };
  } catch (err: any) {
    console.error('createBatchChangeRequest Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function getMyBatchChangeRequests({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select({
      request: batchChangeRequests,
      fromSubject: batches.subject,
      fromGrade: batches.grade,
      toBundleName: bundles.name,
    })
      .from(batchChangeRequests)
      .leftJoin(batches, eq(batchChangeRequests.batchId, batches.id))
      .leftJoin(bundles, eq(batchChangeRequests.toBundleId, bundles.id))
      .where(eq(batchChangeRequests.studentId, user.id))
      .orderBy(desc(batchChangeRequests.createdAt));

    return {
      success: true,
      requests: rows.map((r) => ({
        ...r.request,
        fromSubject: r.fromSubject,
        fromGrade: r.fromGrade,
        toBundleName: r.toBundleName,
      })),
    };
  } catch (err: any) {
    console.error('getMyBatchChangeRequests Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Admin-facing list — every student's change request with both the FROM batch
// and TO bundle resolved to real names, for the admin review tab.
export async function getBatchChangeRequestsAdmin({ headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select({
      request: batchChangeRequests,
      studentName: users.fullName,
      studentEmail: users.email,
      fromSubject: batches.subject,
      fromGrade: batches.grade,
      fromBatchName: batches.name,
      toBundleName: bundles.name,
      toBundleId: bundles.id,
    })
      .from(batchChangeRequests)
      .innerJoin(users, eq(batchChangeRequests.studentId, users.id))
      .leftJoin(batches, eq(batchChangeRequests.batchId, batches.id))
      .leftJoin(bundles, eq(batchChangeRequests.toBundleId, bundles.id))
      .orderBy(desc(batchChangeRequests.createdAt));

    return {
      success: true,
      requests: rows.map((r) => ({
        ...r.request,
        studentName: r.studentName,
        studentEmail: r.studentEmail,
        fromSubject: r.fromSubject,
        fromGrade: r.fromGrade,
        fromBatchName: r.fromBatchName,
        toBundleName: r.toBundleName,
      })),
    };
  } catch (err: any) {
    console.error('getBatchChangeRequestsAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// PATCH { status: 'approved' | 'rejected' } — now surfaced in the admin Batches
// page's "Change Requests" tab.
export async function reviewBatchChangeRequest({ params, body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }
    const { status } = body;
    if (!['approved', 'rejected'].includes(status)) {
      set.status = 400; return { success: false, error: 'status must be approved or rejected.' };
    }

    const updated = await db.update(batchChangeRequests)
      .set({ status, updatedAt: new Date() })
      .where(eq(batchChangeRequests.id, params.id))
      .returning();
    if (updated.length === 0) { set.status = 404; return { success: false, error: 'Request not found.' }; }

    try {
      await createNotification({
        userId: updated[0].studentId,
        category: 'BATCH',
        type: 'BATCH_CHANGE_REVIEWED',
        title: `Batch change ${status}`,
        message: batchChangeReviewed(updated[0].subject, status),
        metadata: { requestId: updated[0].id },
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify student of batch change review:', e);
    }

    return { success: true, request: updated[0] };
  } catch (err: any) {
    console.error('reviewBatchChangeRequest Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
