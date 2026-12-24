import { db } from '../../shared/db';
import { academicSessions, users, students, teachers, batches, batchStudents, admins, timetables, classes, cohorts, payments, promoCodes, classRecordings } from '../../shared/schema';
import { eq, and, count, inArray, desc, isNotNull, isNull, gte, gt } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { createNotification, createBulkNotifications } from '../../shared/notificationHelper';
import {
  batchAssignedToTeacher, batchAssignedToStudent, newBatchCreatedForTeacher,
  batchUpdatedForStudent, batchUpdatedForTeacher, classUpdated,
} from '../../shared/email/templates/preferenceNotifications';
import { invalidateCachePattern } from '../../shared/redis';
import { requireAdmin } from './authHelpers';
import { filterRealPayments } from './paymentControllers';
import { allocateFeePlan } from './feePlanControllers';
import { signAvatarUrls } from '../../shared/storageUrl';
import { normalizeState } from '../../shared/indianStates';
import { deleteClassRecordingAssets } from './cron/recordingCleanupJob';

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

export function serializeBatch(b: any, studentCount?: number) {
  return {
    id: b.id,
    teacherId: b.teacherId,
    cohortId: b.cohortId,
    sectionName: b.sectionName,
    subject: b.subject,
    grade: b.grade,
    name: b.name,
    description: b.description || null,
    availability: JSON.parse(b.availability || '{}'),
    maxStudents: b.maxStudents,
    startDate: b.startDate,
    endDate: b.endDate,
    studentCount: studentCount ?? 0,
    isDeleted: b.isDeleted,
    deletedAt: b.deletedAt,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
    recordingEnabled: b.recordingEnabled,
    recordingExpiryDays: b.recordingExpiryDays,
    recordingMode: b.recordingMode,
    whiteboardMode: b.whiteboardMode,
    studentCamEnabled: b.studentCamEnabled,
    studentMicEnabled: b.studentMicEnabled,
    studentScreenshareEnabled: b.studentScreenshareEnabled,
    teacherPaymentRate: b.teacherPaymentRate,
    isEvaluation: !!b.isEvaluation,
  };
}

// A batch is "completed" once every class it ever generated has finished - a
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

export async function resolveActingStudentId(user: { id: string; roles: string[] }): Promise<string> {
  return user.id;
}

// Student-facing payment history - every payment row across every batch they've
// ever enrolled in, newest first, joined with the batch/bundle for real context
// instead of a bare list of ₹ amounts.
export async function getStudentPaymentHistory({ headers, query, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const studentId = await resolveActingStudentId(user);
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
// Teacher / Student Batches
// ──────────────────────────────────────────────────────────────────────────────

// Additive pagination - a student's batch count is realistically small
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
    const studentId = await resolveActingStudentId(user);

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
      teacherId: batches.teacherId,
      cohortId: batches.cohortId,
      sectionName: batches.sectionName,
      subject: batches.subject,
      grade: batches.grade,
      name: batches.name,
      availability: batches.availability,
      maxStudents: batches.maxStudents,
      startDate: batches.startDate,
      endDate: batches.endDate,
      createdAt: batches.createdAt,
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
    // query inside a per-batch loop) - same N+1 pattern already fixed in the
    // admin equivalent (getAllBatches) but missed here. Down to one query for
    // every batch's students, grouped in memory; count is just that group's
    // length, no separate COUNT query needed. Pagination (applyBatchesPagination
    // below) only slices the already-built result afterward - it never reduced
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
        teacherId: r.teacherId,
        cohortId: r.cohortId,
        sectionName: r.sectionName,
        isCompleted: completionMap.get(r.batchId) || false,
        subject: r.subject,
        grade: r.grade,
        name: r.name,
        availability: JSON.parse(r.availability || '{}'),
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
    // sequential loop - a teacher with a dozen batches meant 20+ awaited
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
// Admin: Directories for batch-creation allocation pickers
// ──────────────────────────────────────────────────────────────────────────────

/**
 * A batch only still occupies someone's schedule if at least one of its classes
 * hasn't finished yet. Demo batches are a single class - once its scheduled time
 * + duration has passed, the batch is over and shouldn't keep cluttering "current
 * schedule" displays or triggering conflict warnings forever. A class also counts
 * as finished if it was explicitly marked COMPLETED (e.g. ended early), even if
 * its scheduled end time technically hasn't elapsed yet - status is checked in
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
      flexibleHours: students.flexibleHours,
      state: students.state,
      isBanned: users.isBanned,
      suspendedUntil: users.suspendedUntil,
      statusReason: users.statusReason,
    })
      .from(students)
      .innerJoin(users, eq(students.id, users.id))
      .where(isNull(users.deletedAt))
      .orderBy(users.fullName);

    // Was 2 sequential round trips PER STUDENT (a batch-join select and
    // filterToActiveBatchIds' own select) - an unpaginated platform-wide
    // directory turned one request into hundreds of sequential queries, the
    // same pool-starvation pattern already fixed in
    // getAllBatches/getStudentBatches. Batched into 2 queries total
    // regardless of student count.
    const studentIds = rows.map((r) => r.id);

    const allBatchRows = studentIds.length > 0
      ? await db.select({
          studentId: batchStudents.studentId,
          id: batches.id,
          subject: batches.subject,
          grade: batches.grade,
          name: batches.name,
          availability: batches.availability,
          cohortId: batches.cohortId,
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
      const existingBatchRows = batchRowsByStudent.get(r.id) ?? [];
      const existingBatches = existingBatchRows
        .filter((b) => activeBatchIds.has(b.id))
        .map((b) => ({ ...b, availability: JSON.parse(b.availability || '{}') }));

      return { ...r, batchCount: existingBatchRows.length, existingBatches };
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
      state: teachers.state,
      flexibleHours: teachers.flexibleHours,
      qualification: teachers.qualification,
      verified: teachers.verified,
      isBanned: users.isBanned,
      suspendedUntil: users.suspendedUntil,
      statusReason: users.statusReason,
      avatarUrl: users.avatarUrl,
    })
      .from(teachers)
      .innerJoin(users, eq(teachers.id, users.id))
      .where(isNull(users.deletedAt))
      .orderBy(users.fullName);

    // Same N+1 fix as getStudentsDirectory above - batched into 2 queries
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
          cohortId: batches.cohortId,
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

// Combined endpoint for CreateBatchModal/EditBatchModal - both need
// students-directory + teachers-directory + cohorts together to populate
// their pickers, and used to fire them as separate concurrent requests each.
// One request, three already-batched queries run in parallel.
export async function getBatchFormData({ headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }
    const [students, teachers, cohortRows] = await Promise.all([
      fetchStudentsDirectory(),
      fetchTeachersDirectory(),
      db.select().from(cohorts).where(eq(cohorts.isActive, true)).orderBy(cohorts.name),
    ]);
    // Raw rows store subjects/subjectSchedule as JSON text columns - parse
    // them here so the frontend's `cohort.subjects.map(...)` gets a real
    // array, not a string.
    const parsedCohorts = cohortRows.map((c) => ({
      ...c,
      subjects: safeJsonParse<string[]>(c.subjects, []),
      subjectSchedule: c.subjectSchedule ? safeJsonParse<any>(c.subjectSchedule, null) : null,
    }));
    return { success: true, students, teachers, cohorts: parsedCohorts };
  } catch (err: any) {
    console.error('getBatchFormData Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Full-detail single-teacher view for the admin directory's click-through modal -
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
      state: teachers.state,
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
      startDate: batches.startDate,
      isDeleted: batches.isDeleted,
      cohortId: batches.cohortId,
      sectionName: batches.sectionName,
    }).from(batches).where(eq(batches.teacherId, t.id)).orderBy(desc(batches.createdAt));

    const batchesWithCounts = [];
    const allStudentIds = new Set<string>();
    for (const b of batchRows) {
      const studentRows = await db.select({ studentId: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, b.id));
      studentRows.forEach((s) => allStudentIds.add(s.studentId));
      batchesWithCounts.push({ ...b, studentCount: studentRows.length });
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
        state: t.state,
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
        activeBatchCount: batchesWithCounts.filter((b) => !b.isDeleted).length,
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

    const { fullName, phone, location, state, preferredLanguage, qualification, yearsExperience, subjectsTaught, bio, flexibleHours } = body;

    if (fullName !== undefined) {
      if (!fullName.trim()) { set.status = 400; return { success: false, error: 'fullName cannot be empty.' }; }
      await db.update(users).set({ fullName: fullName.trim() }).where(eq(users.id, params.id));
    }

    const teacherValues: any = {};
    if (phone !== undefined) teacherValues.phone = phone || null;
    if (location !== undefined) teacherValues.location = location || null;
    if (state !== undefined) {
      const stateResult = normalizeState(state);
      if (!stateResult.ok) { set.status = 400; return { success: false, error: stateResult.error }; }
      teacherValues.state = stateResult.state;
    }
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

// Student-facing teacher profile - the "click your teacher's profile" analog of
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
      availability: batches.availability,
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
      state: teachers.state,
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
      // Contact channels (email/phone) withheld - students get academic context
      // about a shared teacher, not a way to reach them outside platform messaging.
      teacher: {
        id: t.id,
        fullName: t.fullName,
        location: t.location,
        state: t.state,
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
      state: students.state,
      preferredLanguage: students.preferredLanguage,
      flexibleHours: students.flexibleHours,
    })
      .from(students)
      .innerJoin(users, eq(students.id, users.id))
      .where(eq(students.id, params.id))
      .limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Student not found.' }; }
    const s = rows[0];

    const batchRows = await db.select({
      id: batches.id,
      name: batches.name,
      subject: batches.subject,
      grade: batches.grade,
      teacherId: batches.teacherId,
      cohortId: batches.cohortId,
      sectionName: batches.sectionName,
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
        state: s.state,
        preferredLanguage: s.preferredLanguage,
        flexibleHours: s.flexibleHours,
        isBanned: s.isBanned,
        suspendedUntil: s.suspendedUntil,
        statusReason: s.statusReason,
        batches: batchRows.map((b) => ({ ...b, teacherName: teacherNameById.get(b.teacherId) || 'Unknown' })),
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

    const { fullName, phone, location, state, preferredLanguage, flexibleHours } = body;

    if (fullName !== undefined) {
      if (!fullName.trim()) { set.status = 400; return { success: false, error: 'fullName cannot be empty.' }; }
      await db.update(users).set({ fullName: fullName.trim() }).where(eq(users.id, params.id));
    }

    const studentValues: any = {};
    if (phone !== undefined) studentValues.phone = phone || null;
    if (location !== undefined) studentValues.location = location || null;
    if (state !== undefined) {
      const stateResult = normalizeState(state);
      if (!stateResult.ok) { set.status = 400; return { success: false, error: stateResult.error }; }
      studentValues.state = stateResult.state;
    }
    if (preferredLanguage !== undefined) studentValues.preferredLanguage = preferredLanguage || null;
    if (flexibleHours !== undefined) studentValues.flexibleHours = !!flexibleHours;
    if (Object.keys(studentValues).length > 0) {
      await db.update(students).set(studentValues).where(eq(students.id, params.id));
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
 * given availability object, anchored to a specific start date (not "now") - the
 * admin picks the start date when creating a batch. Runs for `weeks` occurrences
 * (default 4, i.e. ~1 month) of each weekly slot.
 *
 * Slots may carry their own `teacherId` (multi-teacher batches assign a teacher
 * per weekly slot) and `subject` - both fall back to the batch-level teacher /
 * plain batch name when absent, so legacy single-teacher availability shapes
 * keep working unchanged.
 */
export async function generateBatchSchedule(
  availObj: Record<string, any>,
  batchId: string,
  teacherId: string,
  batchName: string,
  startDate: Date,
  // The batch's real end date bounds how many weekly occurrences get
  // generated. Null means the section runs indefinitely - the fallback
  // horizon below just needs to exceed MAX_OCCURRENCES weeks so the
  // occurrence cap, not this date, is what actually bounds generation.
  endDate: Date | null = null,
  recordingEnabled: boolean = true,
  recordingExpiryDays: number = 28,
  studentCamEnabled: boolean = true,
  studentMicEnabled: boolean = true,
  studentScreenshareEnabled: boolean = true,
  recordingMode: 'livekit' | 'client' | 'economy' = 'client',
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
      const titleBase = slot.subject ? `${batchName} - ${slot.subject}` : batchName;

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
      // class (comparing raw timestamps would exclude it - the date picker
      // gives midnight, which is before any actual class time that day). No
      // endDate at all means the section runs indefinitely - the fallback
      // horizon just needs to exceed MAX_OCCURRENCES weeks so the occurrence
      // cap below, not this date, is what actually bounds generation.
      const MAX_OCCURRENCES = 104; // ~2 years, regardless of endDate
      const endIST = endDate ? new Date(endDate.getTime() + IST_OFFSET_MS) : null;
      const endBoundaryIST = endIST
        ? new Date(Date.UTC(endIST.getUTCFullYear(), endIST.getUTCMonth(), endIST.getUTCDate(), 23, 59, 59, 999))
        : new Date(startIST.getTime() + (MAX_OCCURRENCES + 1) * 7 * 24 * 60 * 60 * 1000);

      let occurrenceCount = 0;
      while (currentDate <= endBoundaryIST && occurrenceCount < MAX_OCCURRENCES) {
        occurrenceCount++;
        const year = currentDate.getUTCFullYear();
        const month = currentDate.getUTCMonth();
        const day = currentDate.getUTCDate();
        const classDate = new Date(Date.UTC(year, month, day, fromH, fromM, 0, 0) - IST_OFFSET_MS);

        // Idempotency guard - generateBatchSchedule runs again on every batch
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
          // Admin directly picks the teacher + schedule when creating a batch - that
          // IS the approval step in this architecture (no separate "teacher proposes a
          // slot, admin approves it" flow exists anymore), so classes are born approved
          // rather than stuck in PENDING with no UI path to ever approve them.
          status: 'APPROVED',
          batchId: batchId,
          recordingEnabled,
          recordingExpiryDays,
          recordingMode,
          whiteboardMode,
          studentCamEnabled,
          studentMicEnabled,
          studentScreenshareEnabled,
          mode: slot.mode === 'OFFLINE' ? 'OFFLINE' : 'ONLINE',
          roomName: slot.mode === 'OFFLINE' ? slot.room || null : null,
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

// Normalizes the two teacher shapes the batch endpoints accept - new multi-teacher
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

// Every teacher a schedule's slots reference - used to validate slot assignments
// point at real teachers before generating classes, and reused by
// teacherPayoutEligibility.ts to resolve a batch's full teacher set for payout.
export function collectSlotTeacherIds(availObj: Record<string, any>): string[] {
  const ids = new Set<string>();
  for (const settings of Object.values(availObj || {})) {
    if (!(settings as any)?.enabled) continue;
    for (const s of ((settings as any).slots || [])) if (s?.teacherId) ids.add(s.teacherId);
  }
  return Array.from(ids);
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

    const { cohortId, sectionName, name, description, availability, maxStudents, startDate, endDate, studentIds, studentCamEnabled, studentMicEnabled, studentScreenshareEnabled, recordingMode: requestedRecordingMode, whiteboardMode: requestedWhiteboardMode } = body;
    if (!cohortId) {
      set.status = 400;
      return { success: false, error: 'cohortId is required.' };
    }
    if (requestedRecordingMode !== undefined && !['livekit', 'client', 'economy'].includes(requestedRecordingMode)) {
      set.status = 400;
      return { success: false, error: "recordingMode must be 'livekit', 'client', or 'economy'." };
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
    // Nullable, and null uniformly means "runs indefinitely" - a cohort
    // section has no fixed lifetime; admin sets a real endDate only when
    // they decide to actually end it (see the schema comment on
    // batches.endDate). generateBatchSchedule treats a null endDate as a far
    // horizon bounded by its own MAX_OCCURRENCES cap, not a special case here.
    const parsedEndDate = endDate ? new Date(endDate) : null;

    const cohortRows = await db.select().from(cohorts).where(eq(cohorts.id, cohortId)).limit(1);
    if (cohortRows.length === 0) {
      set.status = 404; return { success: false, error: 'Cohort not found.' };
    }
    const cohort = cohortRows[0];
    const batchSubjects: string[] = JSON.parse(cohort.subjects || '[]');
    const batchGrades: string[] = [cohort.grade];
    // Inherited from the cohort template at creation time (see the schema
    // comment on cohorts.recordingEnabled), independently overridable below -
    // same inheritance shape the old bundle-driven creation used.
    let recordingEnabled = cohort.recordingEnabled;
    let recordingExpiryDays = cohort.recordingExpiryDays;
    let recordingMode: 'livekit' | 'client' | 'economy' = cohort.recordingMode;
    let whiteboardMode: 'whiteboard' | 'screenshare' = cohort.whiteboardMode;

    if (requestedRecordingMode !== undefined) recordingMode = requestedRecordingMode;
    if (requestedWhiteboardMode !== undefined) whiteboardMode = requestedWhiteboardMode;

    const [currentSession] = await db.select({ id: academicSessions.id }).from(academicSessions).where(eq(academicSessions.isCurrent, true)).limit(1);
    const [batch] = await db.insert(batches).values({
      academicSessionId: currentSession?.id ?? null,
      teacherId: primaryTeacherId,
      cohortId,
      sectionName: sectionName || '',
      subject: batchSubjects.join(', '),
      grade: batchGrades.join(', '),
      name,
      description: description || null,
      availability: JSON.stringify(availabilityObj),
      maxStudents: maxStudents || 15,
      startDate: parsedStartDate,
      endDate: parsedEndDate,
      recordingEnabled,
      recordingExpiryDays,
      recordingMode,
      whiteboardMode,
      studentCamEnabled: studentCamEnabled !== undefined ? !!studentCamEnabled : true,
      studentMicEnabled: studentMicEnabled !== undefined ? !!studentMicEnabled : true,
      studentScreenshareEnabled: studentScreenshareEnabled !== undefined ? !!studentScreenshareEnabled : true,
    }).returning();

    for (const studentId of studentIds) {
      try {
        await db.insert(batchStudents).values({ batchId: batch.id, studentId }).onConflictDoNothing();
        await allocateFeePlan({ batchId: batch.id, studentId, createdBy: admin.id });
      } catch (e) {
        console.warn('Failed to add student to batch:', studentId, e);
      }
    }

    try {
      // Cohort sections recur weekly, bounded by parsedEndDate if the admin
      // set one, otherwise by generateBatchSchedule's own occurrence cap.
      await generateBatchSchedule(availabilityObj, batch.id, primaryTeacherId, name, parsedStartDate, parsedEndDate, batch.recordingEnabled, batch.recordingExpiryDays, batch.studentCamEnabled, batch.studentMicEnabled, batch.studentScreenshareEnabled, batch.recordingMode, batch.whiteboardMode);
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

/** Replaces a batch's classes from `from` (or 30 minutes from now, whichever is
 * later) with the given weekly schedule. Classes that ran, are about to start,
 * or have recordings are left alone. */
export async function regenerateBatchSchedule(batch: typeof batches.$inferSelect, schedule: Record<string, any>, from: Date | null = null, replaceFrom: Date | null = null) {
  // Removing a class minutes before it starts would delete it under the people joining it.
  const cutoff = new Date(Date.now() + 30 * 60 * 1000);
  const start = replaceFrom && replaceFrom > cutoff ? replaceFrom : cutoff;
  const future = await db.select({ id: classes.id, status: classes.status, recordingUrl: classes.recordingUrl })
    .from(classes).where(and(eq(classes.batchId, batch.id), gte(classes.scheduledFor, start)));
  const ids = future.map((c) => c.id);
  const recorded = new Set(ids.length > 0
    ? (await db.select({ classId: classRecordings.classId }).from(classRecordings).where(inArray(classRecordings.classId, ids))).map((r) => r.classId) : []);
  const removable = future.filter((c) => (c.status === 'PENDING' || c.status === 'APPROVED') && !c.recordingUrl && !recorded.has(c.id)).map((c) => c.id);
  if (removable.length > 0) {
    await db.delete(timetables).where(inArray(timetables.classId, removable));
    await db.delete(classes).where(inArray(classes.id, removable));
  }
  await db.delete(timetables).where(and(eq(timetables.batchId, batch.id), gte(timetables.scheduledDate, start), isNull(timetables.classId)));
  await generateBatchSchedule(schedule, batch.id, batch.teacherId, batch.name, from && from > start ? from : start, batch.endDate, batch.recordingEnabled, batch.recordingExpiryDays, batch.studentCamEnabled, batch.studentMicEnabled, batch.studentScreenshareEnabled, batch.recordingMode, batch.whiteboardMode);
}

// The batch form does not know about room and online/offline, so keep what the
// timetable generator set for a slot that is still at the same time.
function keepSlotPlace(next: Record<string, any>, previousJson: string | null) {
  const before = safeJsonParse<Record<string, any>>(previousJson, {});
  for (const [day, val] of Object.entries(next)) for (const slot of val?.slots ?? []) {
    const old = (before[day]?.slots ?? []).find((o: any) => o.from === slot.from && o.to === slot.to);
    if (old?.mode && !slot.mode) { slot.mode = old.mode; if (old.room) slot.room = old.room; }
  }
  return next;
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Edit an existing batch (name/capacity/teachers/students/schedule).
// Editing the schedule or teachers wipes this batch's FUTURE classes and
// regenerates them - past classes (already taught, possibly recorded) are
// never touched.
// ──────────────────────────────────────────────────────────────────────────────

export async function editBatch({ params, body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const { name, description, maxStudents, startDate, endDate, studentIds, schedule, studentCamEnabled, studentMicEnabled, studentScreenshareEnabled, recordingEnabled, recordingMode, whiteboardMode } = body;
    if (recordingMode !== undefined && !['livekit', 'client', 'economy'].includes(recordingMode)) {
      set.status = 400;
      return { success: false, error: "recordingMode must be 'livekit', 'client', or 'economy'." };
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

    const scheduleObj = schedule && typeof schedule === 'object' ? keepSlotPlace(schedule, existing.availability) : null;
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
        ...(studentCamEnabled !== undefined ? { studentCamEnabled: !!studentCamEnabled } : {}),
        ...(studentMicEnabled !== undefined ? { studentMicEnabled: !!studentMicEnabled } : {}),
        ...(studentScreenshareEnabled !== undefined ? { studentScreenshareEnabled: !!studentScreenshareEnabled } : {}),
        // Only affects classes scheduled from here on (see the schema
        // comment on batches.recordingEnabled / cohorts.recordingEnabled) -
        // classes.recordingEnabled is what record/cleanup actually reads,
        // copied at schedule-generation time, never live from the batch.
        ...(recordingEnabled !== undefined ? { recordingEnabled: !!recordingEnabled } : {}),
        // Same deal as recordingEnabled above - independently editable per batch
        // any time, never re-read from the source cohort template after creation.
        ...(recordingMode !== undefined ? { recordingMode } : {}),
        ...(whiteboardMode !== undefined ? { whiteboardMode } : {}),
        updatedAt: new Date(),
      })
      .where(eq(batches.id, params.id))
      .returning();

    // Reconcile the student roster - add missing, remove dropped. Payment rows
    // are left as-is (refunds/adjustments are a manual admin action).
    const currentStudentRows = await db.select({ studentId: batchStudents.studentId })
      .from(batchStudents).where(eq(batchStudents.batchId, batch.id));
    const currentStudentIds = new Set(currentStudentRows.map((r) => r.studentId));
    const finalStudentIds = new Set<string>(studentIds);

    for (const studentId of finalStudentIds) {
      if (!currentStudentIds.has(studentId)) {
        await db.insert(batchStudents).values({ batchId: batch.id, studentId }).onConflictDoNothing();
        await allocateFeePlan({ batchId: batch.id, studentId, createdBy: admin.id });
      }
    }
    for (const studentId of currentStudentIds) {
      if (!finalStudentIds.has(studentId)) {
        await db.delete(batchStudents).where(and(eq(batchStudents.batchId, batch.id), eq(batchStudents.studentId, studentId)));
      }
    }

    // Regenerate the forward schedule when one was provided: drop every
    // not-yet-taught class (and its timetable rows) and rebuild from the
    // schedule - with per-slot teacher assignments - anchored at whichever is
    // later, now or the batch start date.
    //
    // Deletion is deliberately conservative: only future classes that are still
    // PENDING/APPROVED and have NO recording assets are regenerated. A class that
    // already ran (COMPLETED), is running right now (ACTIVE), or has recordings
    // attached is never deleted - deleting it would cascade-delete its
    // class_recordings rows and orphan the recording URLs, wiping class history.
    if (scheduleObj) {
      try {
        await regenerateBatchSchedule(batch, scheduleObj, parsedStartDate);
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

    let classesGenerated: number | undefined;
    try {
      const [row] = await db.select({ n: count() }).from(classes).where(and(eq(classes.batchId, batch.id), gte(classes.scheduledFor, new Date())));
      classesGenerated = Number(row?.n ?? 0);
    } catch (e) { console.warn('[editBatch] classesGenerated count failed:', e); }

    return { success: true, batch: serializeBatch(batch, finalStudentIds.size), classesGenerated };
  } catch (err: any) {
    console.error('editBatch Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Admin: Cross-teacher schedule viewer (least-priority ask: "show all the
// timetable schedules going on with filters" - a single filterable list rather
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
      mode: classes.mode,
      roomName: classes.roomName,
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
        } catch { /* malformed availability JSON - keep batch-level subject */ }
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

// Full produced timetable of one batch - every generated class occurrence with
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
        // recordings and attendance - only notes can change on those rows.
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
// or has recording assets can only have its title/agenda changed - rescheduling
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
          ? 'This class is live right now - it cannot be rescheduled or reassigned.'
          : 'This class already ran (or has recordings attached) - only its title and agenda can be edited, so past recordings stay linked to the correct session.',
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

// Cheap summary stats for the Batches page header - separate from
// getAllBatches since that's paginated (20/page) and can't answer "how many
// total" questions without fetching everything.
export async function getBatchesStats({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (!user.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const activeBatchRows = await db.select({ maxStudents: batches.maxStudents, studentCount: count(batchStudents.studentId) })
      .from(batches)
      .leftJoin(batchStudents, eq(batchStudents.batchId, batches.id))
      .where(eq(batches.isDeleted, false))
      .groupBy(batches.id, batches.maxStudents);

    const activeBatches = activeBatchRows.length;
    const fullBatches = activeBatchRows.filter((b) => b.studentCount >= b.maxStudents).length;
    const totalEnrolled = activeBatchRows.reduce((sum, b) => sum + b.studentCount, 0);
    const totalCapacity = activeBatchRows.reduce((sum, b) => sum + b.maxStudents, 0);
    const avgBatchSize = activeBatches > 0 ? totalEnrolled / activeBatches : 0;

    return {
      success: true,
      stats: {
        activeBatches,
        avgBatchSize: Math.round(avgBatchSize * 10) / 10,
        fullBatches,
        totalEnrolled,
        totalCapacity,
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

    // Cursor-free offset pagination - fine here since the list is ordered by
    // createdAt (append-only) and the admin UI's own inserts/deletes are rare
    // and user-driven, so the "item shifts a page" edge case offset paging is
    // normally vulnerable to isn't a real concern for this view.
    const limit = Math.min(Math.max(parseInt(query?.limit, 10) || 20, 1), 100);
    const offset = Math.max(parseInt(query?.offset, 10) || 0, 0);

    // status=active (default) hides soft-deleted batches everywhere they'd
    // normally show up; status=deleted is the admin-only "Deleted" tab;
    // status=all shows both (used for search that shouldn't silently miss
    // a deleted record the admin is specifically looking for).
    const statusFilter = query?.status === 'deleted' ? true : query?.status === 'all' ? undefined : false;

    // Was 1 + 3*N sequential round trips (count + teacher-name + student-list
    // queries inside a per-batch loop) - with 31 batches that's 94 round trips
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
      .where(
        statusFilter === undefined ? undefined : eq(batches.isDeleted, statusFilter),
      )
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

    const result = rows.map(({ batch: b, teacherName }) => {
      const studentsInBatch = studentsByBatch.get(b.id) ?? [];
      return {
        ...serializeBatch(b, studentsInBatch.length),
        teacherName: teacherName || 'Unknown',
        students: studentsInBatch,
        isCompleted: completionMap.get(b.id) || false,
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
// (classes, timetables, and via real FK cascade batch_students/payments) -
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

// Admin-only, bulk: the real, irreversible delete - only ever reachable from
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
    // batch_students, payments (cascade) are handled by their own real FK
    // constraints once this final delete runs.
    await db.delete(batches).where(inArray(batches.id, batchIds));

    try { await invalidateCachePattern('schedule:*'); } catch (e) { console.warn('[Admin Batch Permanent Delete] Cache invalidation failed:', e); }

    return { success: true, deletedBatchIds: batchIds, deletedClassCount: classRows.length };
  } catch (err: any) {
    console.error('permanentlyDeleteBatchesAdmin Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

