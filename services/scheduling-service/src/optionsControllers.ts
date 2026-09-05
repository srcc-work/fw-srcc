import { db } from '../../shared/db';
import {
  subjectOptions, gradeOptions, boardOptions, languageOptions,
  degreeOptions, timeSlotOptions, mediumOptions, gradeRangeOptions,
} from '../../shared/schema';
import { eq } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { ensureDefaultSubjectBundlesForAllGrades, ensureDefaultGradeBundlesForAllSubjects } from './bundleControllers';

const TABLES = {
  subject: subjectOptions,
  grade: gradeOptions,
  board: boardOptions,
  language: languageOptions,
  degree: degreeOptions,
  timeSlot: timeSlotOptions,
  medium: mediumOptions,
  gradeRange: gradeRangeOptions,
} as const;

type OptionType = keyof typeof TABLES;

function isOptionType(t: string): t is OptionType {
  return t in TABLES;
}

// Public — every option list in one response. Landing's demo-booking modals
// (and any other form needing several of these dropdowns at once) used to
// call /options/:type once per type — 5-7 separate concurrent requests for
// one form, all landing on the same busy scheduling-service. Each of these
// tables is small and admin-curated, so fetching all of them is one cheap
// round trip each, run in parallel — a fixed 8 queries regardless of how
// many types the caller actually needs, replacing what used to be 8 separate
// HTTP requests.
let cachedAllOptions: { timestamp: number; data: Record<string, unknown> } | null = null;
const OPTIONS_CACHE_TTL_MS = 30_000;

export async function getAllOptions() {
  const now = Date.now();
  if (cachedAllOptions && (now - cachedAllOptions.timestamp) < OPTIONS_CACHE_TTL_MS) {
    return { success: true, options: cachedAllOptions.data };
  }
  const entries = Object.entries(TABLES) as [OptionType, typeof TABLES[OptionType]][];
  const options: Record<string, unknown> = {};
  for (const [type, table] of entries) {
    options[type] = await db.select().from(table).orderBy(table.name);
  }
  cachedAllOptions = { timestamp: now, data: options };
  return { success: true, options };
}

// Public — landing/admin/learn/host dropdowns all read from here, no hardcoded lists.
export async function getOptions({ params, set }: any) {
  const type = params.type;
  if (!isOptionType(type)) {
    set.status = 400;
    return { success: false, error: `Unknown option type: ${type}` };
  }
  const table = TABLES[type];
  const rows = await db.select().from(table).orderBy(table.name);
  return { success: true, options: rows };
}

// Admin-only — find-or-create so a newly typed option persists for everyone else's
// dropdown, without letting unauthenticated public forms pollute the shared lists.
export async function createOption({ params, body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const type = params.type;
    if (!isOptionType(type)) {
      set.status = 400;
      return { success: false, error: `Unknown option type: ${type}` };
    }

    const name = (body?.name || '').trim();
    if (!name) {
      set.status = 400; return { success: false, error: 'name is required.' };
    }

    const table = TABLES[type];
    const inserted = await db.insert(table).values({ name }).onConflictDoNothing().returning();
    if (inserted.length > 0) {
      // A brand-new subject or grade should always have something purchasable
      // on course-selection, not just a name in a dropdown — best-effort, a
      // failure here shouldn't fail the option creation itself. Bundles are
      // one per (subject, grade) pair, so a new subject needs one per
      // existing grade and vice versa.
      if (type === 'subject') {
        try {
          await ensureDefaultSubjectBundlesForAllGrades(name);
        } catch (err) {
          console.warn('[Bundles] Failed to auto-create default bundles for new subject:', name, err);
        }
      } else if (type === 'grade') {
        try {
          await ensureDefaultGradeBundlesForAllSubjects(name);
        } catch (err) {
          console.warn('[Bundles] Failed to auto-create default bundles for new grade:', name, err);
        }
      }
      return { success: true, option: inserted[0] };
    }

    const existing = await db.select().from(table).where(eq(table.name, name)).limit(1);
    return { success: true, option: existing[0] };
  } catch (err: any) {
    console.error('createOption Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Admin-only — renames an existing option. Doesn't touch anything that already
// stored the old name as free text (e.g. a bundle's subjects JSON array), same
// caveat as any admin-curated option list — rename sparingly for lists already in use.
export async function updateOption({ params, body, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const type = params.type;
    if (!isOptionType(type)) {
      set.status = 400;
      return { success: false, error: `Unknown option type: ${type}` };
    }

    const name = (body?.name || '').trim();
    if (!name) {
      set.status = 400; return { success: false, error: 'name is required.' };
    }

    const table = TABLES[type];
    const updated = await db.update(table).set({ name }).where(eq(table.id, params.id)).returning();
    if (updated.length === 0) { set.status = 404; return { success: false, error: 'Option not found.' }; }
    return { success: true, option: updated[0] };
  } catch (err: any) {
    console.error('updateOption Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Admin-only — removes an option from the dropdown going forward. Existing
// records that already stored this value as free text are untouched.
export async function deleteOption({ params, headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const type = params.type;
    if (!isOptionType(type)) {
      set.status = 400;
      return { success: false, error: `Unknown option type: ${type}` };
    }

    const table = TABLES[type];
    await db.delete(table).where(eq(table.id, params.id));
    return { success: true };
  } catch (err: any) {
    console.error('deleteOption Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
