import { db } from '../../shared/db';
import { cohorts, batches } from '../../shared/schema';
import { eq } from 'drizzle-orm';
import { requireAdmin } from './authHelpers';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function serializeCohort(c: typeof cohorts.$inferSelect) {
  return {
    ...c,
    subjects: safeJsonParse<string[]>(c.subjects, []),
    subjectSchedule: c.subjectSchedule ? safeJsonParse<any>(c.subjectSchedule, null) : null,
  };
}

export async function getCohortsAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(cohorts).orderBy(cohorts.name);
    return { success: true, cohorts: rows.map(serializeCohort) };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('getCohortsAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function upsertCohortAdmin({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);

    const { name, grade, subjects, fee, description, subjectSchedule, recordingEnabled, recordingExpiryDays, recordingMode, whiteboardMode, isActive } = body;

    if (!params?.id) {
      if (!name || !name.trim()) { set.status = 400; return { success: false, error: 'name is required.' }; }
      if (!grade || !grade.trim()) { set.status = 400; return { success: false, error: 'grade is required.' }; }
    }
    if (subjects !== undefined && !Array.isArray(subjects)) {
      set.status = 400; return { success: false, error: 'subjects must be an array.' };
    }
    if (fee !== undefined && (typeof fee !== 'number' || fee < 0)) {
      set.status = 400; return { success: false, error: 'fee must be a non-negative number.' };
    }
    if (recordingMode !== undefined && !['livekit', 'client', 'economy'].includes(recordingMode)) {
      set.status = 400; return { success: false, error: "recordingMode must be 'livekit', 'client', or 'economy'." };
    }
    if (whiteboardMode !== undefined && !['whiteboard', 'screenshare'].includes(whiteboardMode)) {
      set.status = 400; return { success: false, error: "whiteboardMode must be 'whiteboard' or 'screenshare'." };
    }

    const values: any = { updatedAt: new Date() };
    if (name !== undefined) values.name = name.trim();
    if (grade !== undefined) values.grade = grade.trim();
    if (subjects !== undefined) values.subjects = JSON.stringify(subjects);
    if (fee !== undefined) values.fee = fee;
    if (description !== undefined) values.description = description || null;
    if (subjectSchedule !== undefined) values.subjectSchedule = subjectSchedule ? JSON.stringify(subjectSchedule) : null;
    if (recordingEnabled !== undefined) values.recordingEnabled = !!recordingEnabled;
    if (recordingExpiryDays !== undefined) values.recordingExpiryDays = Number(recordingExpiryDays);
    if (recordingMode !== undefined) values.recordingMode = recordingMode;
    if (whiteboardMode !== undefined) values.whiteboardMode = whiteboardMode;
    if (isActive !== undefined) values.isActive = !!isActive;

    if (params?.id) {
      const existing = await db.select({ id: cohorts.id }).from(cohorts).where(eq(cohorts.id, params.id)).limit(1);
      if (existing.length === 0) { set.status = 404; return { success: false, error: 'Cohort not found.' }; }
      const [updated] = await db.update(cohorts).set(values).where(eq(cohorts.id, params.id)).returning();
      return { success: true, cohort: serializeCohort(updated) };
    }

    const [created] = await db.insert(cohorts).values({
      name: values.name,
      grade: values.grade,
      subjects: values.subjects ?? '[]',
      fee: values.fee ?? 0,
      description: values.description ?? null,
      subjectSchedule: values.subjectSchedule ?? null,
      recordingEnabled: values.recordingEnabled ?? true,
      recordingExpiryDays: values.recordingExpiryDays ?? 28,
      recordingMode: values.recordingMode ?? 'client',
      whiteboardMode: values.whiteboardMode ?? 'screenshare',
      isActive: values.isActive ?? true,
    }).returning();
    return { success: true, cohort: serializeCohort(created) };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('upsertCohortAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    if (err.code === '23505') { set.status = 409; return { success: false, error: 'A cohort with this name already exists.' }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function deleteCohortAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const existing = await db.select({ id: cohorts.id }).from(cohorts).where(eq(cohorts.id, params.id)).limit(1);
    if (existing.length === 0) { set.status = 404; return { success: false, error: 'Cohort not found.' }; }

    try {
      await db.delete(cohorts).where(eq(cohorts.id, params.id));
    } catch (e: any) {
      // Postgres FK violation from batches.cohortId's onDelete: 'restrict' -
      // this cohort still has live sections, surface a friendly error
      // instead of the raw DB constraint message.
      if (e?.code === '23503') {
        set.status = 400;
        return { success: false, error: "End this cohort's sections first before deleting it." };
      }
      throw e;
    }
    return { success: true };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('deleteCohortAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

const DEFAULT_COHORTS = [
  { name: 'Achiever XI', grade: 'XI', subjects: ['Accounts', 'Business Studies', 'Economics', 'Applied Maths'] },
  { name: 'Achiever XII', grade: 'XII', subjects: ['Accounts', 'Business Studies', 'Economics', 'Applied Maths'] },
  { name: 'Pace XI', grade: 'XI', subjects: ['Accounts', 'Business Studies', 'Economics'] },
  { name: 'Pace XII', grade: 'XII', subjects: ['Accounts', 'Business Studies', 'Economics'] },
];

// Idempotent - inserts only cohorts that don't already exist by name.
// fee defaults to 0; admin sets the real amount via the Cohorts admin page.
export async function seedDefaultCohorts() {
  for (const c of DEFAULT_COHORTS) {
    await db.insert(cohorts).values({
      name: c.name,
      grade: c.grade,
      subjects: JSON.stringify(c.subjects),
      fee: 0,
    }).onConflictDoNothing();
  }
}

export async function seedDefaultCohortsAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    await seedDefaultCohorts();
    const rows = await db.select().from(cohorts).orderBy(cohorts.name);
    return { success: true, cohorts: rows.map(serializeCohort) };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    console.error('seedDefaultCohortsAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
