import { db } from '../../shared/db';
import { bundles, batches, gradeOptions, subjectOptions, classes, timetables, exams, inboxConversations, studentRequests } from '../../shared/schema';
import { eq, desc, inArray, and, or } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';

export const DEFAULT_INDIVIDUAL_BUNDLE_PRICE = 1500;

// Every (subject, grade) pair should have a baseline single-subject bundle so
// course-selection always has *something* purchasable, even before an admin
// has built a custom combo — one bundle per grade (not one bundle spanning
// every grade), matching how this platform actually prices tutoring
// ("classes" = grades here, e.g. the admin-authored "Biology - class 10th").
// Idempotent: does nothing if a bundle already exists covering exactly this
// one subject at exactly this one grade. Exported so optionsControllers.ts
// can call it right after a new subject or grade option is created.
export async function ensureDefaultSubjectBundle(subjectName: string, gradeName: string): Promise<void> {
  const existing = await db.select({ id: bundles.id, subjects: bundles.subjects, grades: bundles.grades })
    .from(bundles)
    .where(eq(bundles.bundleType, 'individual'));
  const alreadyHasOne = existing.some((b) => {
    try {
      const subs = JSON.parse(b.subjects || '[]');
      const grds = JSON.parse(b.grades || '[]');
      return Array.isArray(subs) && subs.length === 1 && subs[0] === subjectName
        && Array.isArray(grds) && grds.length === 1 && grds[0] === gradeName;
    } catch {
      return false;
    }
  });
  if (alreadyHasOne) return;

  await db.insert(bundles).values({
    name: `${subjectName} — ${gradeName}`,
    subjects: JSON.stringify([subjectName]),
    grades: JSON.stringify([gradeName]),
    boards: JSON.stringify([]),
    languages: JSON.stringify([]),
    monthlyPrice: DEFAULT_INDIVIDUAL_BUNDLE_PRICE,
    bundleType: 'individual',
    isFeatured: false,
  });
}

// Ensures every (subject, grade) combination currently in the option tables
// has a bundle — called after a new subject OR grade option is created (a new
// grade needs bundles for every existing subject; a new subject needs bundles
// for every existing grade), and by the one-off admin backfill below.
export async function ensureDefaultSubjectBundlesForAllGrades(subjectName: string): Promise<number> {
  const grades = await db.select({ name: gradeOptions.name }).from(gradeOptions);
  let created = 0;
  for (const g of grades) {
    const before = await db.select({ id: bundles.id }).from(bundles).where(eq(bundles.bundleType, 'individual'));
    await ensureDefaultSubjectBundle(subjectName, g.name);
    const after = await db.select({ id: bundles.id }).from(bundles).where(eq(bundles.bundleType, 'individual'));
    if (after.length > before.length) created += 1;
  }
  return created;
}

export async function ensureDefaultGradeBundlesForAllSubjects(gradeName: string): Promise<number> {
  const subjects = await db.select({ name: subjectOptions.name }).from(subjectOptions);
  let created = 0;
  for (const s of subjects) {
    const before = await db.select({ id: bundles.id }).from(bundles).where(eq(bundles.bundleType, 'individual'));
    await ensureDefaultSubjectBundle(s.name, gradeName);
    const after = await db.select({ id: bundles.id }).from(bundles).where(eq(bundles.bundleType, 'individual'));
    if (after.length > before.length) created += 1;
  }
  return created;
}

// Sizes with no explicit entry in pricingBySize aren't offered for this bundle at
// all, except for legacy bundles created before this column existed (empty/null) —
// those still offer all three at the flat monthlyPrice for backward compatibility.
function resolvePricingBySize(pricingBySizeJson: string | null, monthlyPrice: number): Record<string, number> {
  if (!pricingBySizeJson) {
    return { solo: monthlyPrice, duo: monthlyPrice, squad: monthlyPrice };
  }
  try {
    const parsed = JSON.parse(pricingBySizeJson);
    return Object.keys(parsed).length > 0 ? parsed : { solo: monthlyPrice, duo: monthlyPrice, squad: monthlyPrice };
  } catch {
    return { solo: monthlyPrice, duo: monthlyPrice, squad: monthlyPrice };
  }
}

// Single source of truth for turning an admin-set promotional discount into an
// actual rupee amount — called from both the student-facing display price
// (getCourseSelectionData) and the real Razorpay checkout amount
// (resolveCartItems), so the two can never disagree. `monthlyPrice`/
// `pricingBySize` on the raw DB row and on serializeBundle's own output stay the
// RAW, pre-discount, admin-editable base price — only the explicit
// `effectiveMonthlyPrice`/`effectivePricingBySize` fields (and whatever a caller
// derives from applyBundleDiscount directly) are post-discount. Keeping the base
// price untouched here is what stops a discount from silently compounding if an
// admin re-saves a bundle after seeing its serialized form.
export function applyBundleDiscount(amount: number, discountType: string | null | undefined, discountValue: number | null | undefined): number {
  if (!discountType || !discountValue || discountValue <= 0) return amount;
  if (discountType === 'percent') {
    return Math.max(1, Math.round(amount * (1 - Math.min(discountValue, 100) / 100)));
  }
  return Math.max(1, Math.round(amount - discountValue));
}

export function getBundleDiscountLabel(discountType: string | null | undefined, discountValue: number | null | undefined): string | null {
  if (!discountType || !discountValue || discountValue <= 0) return null;
  return discountType === 'percent' ? `${discountValue}% OFF` : `₹${discountValue} OFF`;
}

export function serializeBundle(b: any) {
  const rawPricingBySize = resolvePricingBySize(b.pricingBySize, b.monthlyPrice);
  const effectivePricingBySize: Record<string, number> = {};
  for (const [size, price] of Object.entries(rawPricingBySize)) {
    effectivePricingBySize[size] = applyBundleDiscount(price as number, b.discountType, b.discountValue);
  }
  return {
    id: b.id,
    name: b.name,
    description: b.description || null,
    subjects: JSON.parse(b.subjects || '[]'),
    grades: JSON.parse(b.grades || '[]'),
    boards: JSON.parse(b.boards || '[]'),
    languages: JSON.parse(b.languages || '[]'),
    monthlyPrice: b.monthlyPrice,
    bundleType: b.bundleType,
    isFeatured: b.isFeatured,
    discountType: b.discountType || null,
    discountValue: b.discountValue || null,
    discountLabel: getBundleDiscountLabel(b.discountType, b.discountValue),
    effectiveMonthlyPrice: applyBundleDiscount(b.monthlyPrice, b.discountType, b.discountValue),
    effectivePricingBySize,
    subjectSchedule: b.subjectSchedule ? JSON.parse(b.subjectSchedule) : {},
    listPrice: b.listPrice,
    pricingBySize: rawPricingBySize,
    recordingEnabled: b.recordingEnabled,
    recordingExpiryDays: b.recordingExpiryDays,
    recordingMode: b.recordingMode,
    whiteboardMode: b.whiteboardMode,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

const RECOMMENDATION_SIZES = ['solo', 'duo', 'squad'] as const;
const FVP_RANK_SIZE = 'solo';

// Admin-tunable via the `recommendation_settings` table (single row, id='default')
// — see recommendationSettingsControllers.ts for the read/write endpoints. These
// are the fallback used whenever no row exists yet (fresh DB) or a caller doesn't
// pass settings explicitly.
export interface RecommendationAlgoSettings {
  valueMultiplierWeight: number;
  coverageWeight: number;
  bonusSubjectWeight: number;
  maxBonusSubjectsCounted: number;
  maxRecommendations: number;
  enableVirtualPacks: boolean;
  maxVirtualBonusSubjects: number;
}

export const DEFAULT_RECOMMENDATION_SETTINGS: RecommendationAlgoSettings = {
  valueMultiplierWeight: 40,
  coverageWeight: 40,
  bonusSubjectWeight: 10,
  maxBonusSubjectsCounted: 4,
  maxRecommendations: 3,
  enableVirtualPacks: true,
  maxVirtualBonusSubjects: 2,
};

export interface FlexValueRecommendation {
  id: string | null;
  isVirtual: boolean;
  name: string;
  subjects: string[];
  grades: string[];
  boards: string[];
  languages: string[];
  bundleType: string;
  monthlyPrice: number;
  pricingBySize: Record<string, number>;
  listPrice: number | null;
  discountLabel: string | null;
  isFeatured: boolean;
  coveredDemoSubjects: string[];
  bonusSubjects: string[];
  coverageRatio: number;
  flexValuePoints: number;
  valueMultiplier: number;
  individualEquivalentBySize: Record<string, number>;
  savingsAmount: number;
  savingsPct: number;
  virtualComponentBundleIds: string[] | null;
}

// "Flex Value Points" — a single comparable score for how good a multi-subject
// bundle is for THIS student's specific demo subjects, weighing three things:
//   1. valueMultiplier — how much the bundle would cost if its subjects were
//      each bought as separate individual bundles, divided by the bundle's
//      actual price (the "flat bundle" the student would otherwise buy).
//      >1 means genuine rupee savings vs buying separately.
//   2. coverageRatio — what fraction of the subjects the student actually
//      demoed for this bundle covers. A bundle that misses half of what they
//      asked for isn't as useful even if it's individually cheap.
//   3. bonusSubjects — subjects included beyond what the student demoed for
//      (e.g. a language elective riding along with their core subjects),
//      capped so a single bloated bundle can't dominate purely on subject count.
// Ranked at a fixed reference size (solo) so the Recommended section doesn't
// visibly reorder as the student toggles batch size elsewhere on the page —
// individualEquivalentBySize is still returned per-size so the frontend can
// recompute the live "Nx more value" / savings text to match whatever size is
// actually selected without re-deriving the weighting itself.
export function buildFlexValueRecommendations(
  gradeBundles: any[],
  demoSubjects: string[],
  grade: string,
  settings: RecommendationAlgoSettings = DEFAULT_RECOMMENDATION_SETTINGS,
): FlexValueRecommendation[] {
  if (demoSubjects.length === 0) return [];

  const individualBundles = gradeBundles.filter((b) => b.bundleType === 'individual');
  function individualPrice(subject: string, size: string): number {
    const match = individualBundles.find((b) => b.subjects.length === 1 && b.subjects[0] === subject);
    if (!match) return DEFAULT_INDIVIDUAL_BUNDLE_PRICE;
    return match.pricingBySize?.[size] ?? match.monthlyPrice ?? DEFAULT_INDIVIDUAL_BUNDLE_PRICE;
  }

  function scoreCandidate(candidate: {
    id: string | null; name: string; subjects: string[]; grades: string[]; boards: string[]; languages: string[];
    bundleType: string; monthlyPrice: number; pricingBySize: Record<string, number>; listPrice: number | null;
    discountLabel: string | null; isFeatured: boolean; virtualComponentBundleIds: string[] | null;
  }): FlexValueRecommendation {
    const individualEquivalentBySize: Record<string, number> = {};
    for (const size of RECOMMENDATION_SIZES) {
      individualEquivalentBySize[size] = candidate.subjects.reduce((sum, s) => sum + individualPrice(s, size), 0);
    }
    const price = candidate.pricingBySize[FVP_RANK_SIZE] ?? candidate.monthlyPrice;
    const individualEquivalent = individualEquivalentBySize[FVP_RANK_SIZE];
    const coveredDemoSubjects = candidate.subjects.filter((s) => demoSubjects.includes(s));
    const bonusSubjects = candidate.subjects.filter((s) => !demoSubjects.includes(s));
    const coverageRatio = coveredDemoSubjects.length / demoSubjects.length;
    const valueMultiplier = price > 0 ? individualEquivalent / price : 1;
    const savingsAmount = Math.max(0, individualEquivalent - price);
    const savingsPct = individualEquivalent > 0 ? (savingsAmount / individualEquivalent) * 100 : 0;
    const flexValuePoints = Math.round(
      valueMultiplier * settings.valueMultiplierWeight
      + coverageRatio * settings.coverageWeight
      + Math.min(bonusSubjects.length, settings.maxBonusSubjectsCounted) * settings.bonusSubjectWeight,
    );
    return {
      ...candidate,
      isVirtual: candidate.id === null,
      coveredDemoSubjects,
      bonusSubjects,
      coverageRatio: Math.round(coverageRatio * 100) / 100,
      flexValuePoints,
      valueMultiplier: Math.round(valueMultiplier * 100) / 100,
      individualEquivalentBySize,
      savingsAmount,
      savingsPct: Math.round(savingsPct),
    };
  }

  // Real candidates: purchasable combo/full/language bundles covering at least
  // one of the student's demo subjects.
  const realCandidates = gradeBundles
    .filter((b) => b.bundleType !== 'individual' && !b.alreadyRequested && !b.subjectConflict)
    .filter((b) => b.subjects.some((s: string) => demoSubjects.includes(s)))
    .map((b) => scoreCandidate({
      id: b.id, name: b.name, subjects: b.subjects, grades: b.grades, boards: b.boards, languages: b.languages,
      bundleType: b.bundleType, monthlyPrice: b.monthlyPrice, pricingBySize: b.pricingBySize, listPrice: b.listPrice,
      discountLabel: b.discountLabel, isFeatured: b.isFeatured, virtualComponentBundleIds: null,
    }));

  const bestCoverage = realCandidates.reduce((max, c) => Math.max(max, c.coverageRatio), 0);

  let virtualCandidate: FlexValueRecommendation | null = null;
  if (bestCoverage < 1 && settings.enableVirtualPacks) {
    // No real bundle fully covers everything the student demoed for — synthesize
    // a multi-subject pack from real per-subject individual pricing (no fabricated
    // discount, fully honest — same total as adding each individually), with up
    // to 2 "bonus" subjects picked by real co-occurrence in this grade's existing
    // combo/full/language bundles. This is NOT a hardcoded subject taxonomy (no
    // "STEM"/"Language"/"Commerce" name list) — it's derived purely from what
    // admin has already grouped together elsewhere at this grade, so it degrades
    // gracefully (no bonus subjects, hence no virtual card) if nothing does.
    const comboBundles = gradeBundles.filter((b) => b.bundleType !== 'individual');
    const coOccurrence = new Map<string, number>();
    for (const b of comboBundles) {
      if (!b.subjects.some((s: string) => demoSubjects.includes(s))) continue;
      for (const s of b.subjects) {
        if (demoSubjects.includes(s)) continue;
        coOccurrence.set(s, (coOccurrence.get(s) || 0) + 1);
      }
    }
    const bonusSubjects = Array.from(coOccurrence.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, settings.maxVirtualBonusSubjects)
      .map(([s]) => s);

    if (bonusSubjects.length > 0) {
      const virtualSubjects = [...demoSubjects, ...bonusSubjects];
      const virtualPricingBySize: Record<string, number> = {};
      for (const size of RECOMMENDATION_SIZES) {
        virtualPricingBySize[size] = virtualSubjects.reduce((sum, s) => sum + individualPrice(s, size), 0);
      }
      virtualCandidate = scoreCandidate({
        id: null,
        name: `${demoSubjects.join(' + ')} + ${bonusSubjects.join(' + ')} Pack (Suggested)`,
        subjects: virtualSubjects,
        grades: [grade],
        boards: [],
        languages: [],
        bundleType: 'combo',
        monthlyPrice: virtualPricingBySize.solo,
        pricingBySize: virtualPricingBySize,
        listPrice: null,
        discountLabel: null,
        isFeatured: false,
        virtualComponentBundleIds: virtualSubjects
          .map((s) => individualBundles.find((b) => b.subjects.length === 1 && b.subjects[0] === s)?.id)
          .filter((id): id is string => !!id),
      });
    }
  }

  const all = virtualCandidate ? [...realCandidates, virtualCandidate] : realCandidates;
  return all.sort((a, b) => b.flexValuePoints - a.flexValuePoints).slice(0, settings.maxRecommendations);
}

export async function requireAdmin(headers: any) {
  const admin = await verifyToken(headers['authorization']);
  if (!admin.roles.includes('ADMIN')) {
    const err: any = new Error('Forbidden: Admin only.');
    err.forbidden = true;
    throw err;
  }
  return admin;
}

// Admin-only — batch creation reads this list to populate the bundle picker.
export async function getBundles({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(bundles).orderBy(desc(bundles.createdAt));

    const batchRows = await db.select({
      bundleId: batches.bundleId,
      approved: batches.approved,
    }).from(batches);
    const activeBatchCounts = new Map<string, number>();
    for (const b of batchRows) {
      if (!b.bundleId || !b.approved) continue;
      activeBatchCounts.set(b.bundleId, (activeBatchCounts.get(b.bundleId) || 0) + 1);
    }

    return {
      success: true,
      bundles: rows.map((r) => ({
        ...serializeBundle(r),
        activeBatchCount: activeBatchCounts.get(r.id) || 0,
      })),
    };
  } catch (err: any) {
    console.error('getBundles Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

const VALID_BUNDLE_TYPES = ['individual', 'combo', 'full', 'language'];
const VALID_SIZES = ['solo', 'duo', 'squad'];
const VALID_DISCOUNT_TYPES = ['percent', 'flat'];
const VALID_RECORDING_MODES = ['livekit', 'client'];
const VALID_WHITEBOARD_MODES = ['whiteboard', 'screenshare'];

export async function upsertBundle({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const {
      name, description, subjects, grades, boards, languages, monthlyPrice,
      bundleType, isFeatured, subjectSchedule, listPrice, pricingBySize,
      discountType, discountValue, recordingEnabled, recordingExpiryDays, recordingMode, whiteboardMode,
    } = body;

    if (!name || !Array.isArray(subjects) || subjects.length === 0 || !Array.isArray(grades) || grades.length === 0 || !monthlyPrice) {
      set.status = 400;
      return { success: false, error: 'name, at least one subject, at least one grade, and monthlyPrice are required.' };
    }
    if (bundleType && !VALID_BUNDLE_TYPES.includes(bundleType)) {
      set.status = 400;
      return { success: false, error: `bundleType must be one of: ${VALID_BUNDLE_TYPES.join(', ')}.` };
    }
    if (pricingBySize && typeof pricingBySize === 'object') {
      const invalidKeys = Object.keys(pricingBySize).filter((k) => !VALID_SIZES.includes(k));
      if (invalidKeys.length > 0) {
        set.status = 400;
        return { success: false, error: `pricingBySize keys must be solo/duo/squad, got: ${invalidKeys.join(', ')}.` };
      }
    }
    if (discountType && !VALID_DISCOUNT_TYPES.includes(discountType)) {
      set.status = 400;
      return { success: false, error: `discountType must be one of: ${VALID_DISCOUNT_TYPES.join(', ')}.` };
    }
    if (discountType && (!discountValue || discountValue <= 0)) {
      set.status = 400;
      return { success: false, error: 'discountValue must be a positive number when discountType is set.' };
    }
    if (discountType === 'percent' && discountValue > 100) {
      set.status = 400;
      return { success: false, error: 'A percent discount cannot exceed 100.' };
    }
    if (recordingExpiryDays !== undefined && (!Number.isInteger(recordingExpiryDays) || recordingExpiryDays < 1)) {
      set.status = 400;
      return { success: false, error: 'recordingExpiryDays must be a positive integer.' };
    }
    if (recordingMode !== undefined && !VALID_RECORDING_MODES.includes(recordingMode)) {
      set.status = 400;
      return { success: false, error: `recordingMode must be one of: ${VALID_RECORDING_MODES.join(', ')}.` };
    }
    if (whiteboardMode !== undefined && !VALID_WHITEBOARD_MODES.includes(whiteboardMode)) {
      set.status = 400;
      return { success: false, error: `whiteboardMode must be one of: ${VALID_WHITEBOARD_MODES.join(', ')}.` };
    }

    // Omitted on an edit -> leave the existing value alone rather than reset to
    // the default; explicit, or a brand-new bundle -> default to on/28 (kept on
    // by default per product decision, only an explicit false turns it off).
    const includeRecordingEnabled = recordingEnabled !== undefined || !params?.id;
    const includeRecordingExpiryDays = recordingExpiryDays !== undefined || !params?.id;
    // Same omitted-on-edit-leave-alone pattern; a brand-new bundle defaults to
    // 'client' (see recordingModeEnum in schema.ts for why that's the default).
    const includeRecordingMode = recordingMode !== undefined || !params?.id;
    // Same pattern — a brand-new bundle defaults to 'screenshare' (see
    // whiteboardModeEnum in schema.ts for why that's the default).
    const includeWhiteboardMode = whiteboardMode !== undefined || !params?.id;

    const values = {
      name,
      description: description || null,
      subjects: JSON.stringify(subjects),
      grades: JSON.stringify(grades),
      boards: JSON.stringify(boards || []),
      languages: JSON.stringify(languages || []),
      monthlyPrice,
      bundleType: bundleType || 'combo',
      isFeatured: !!isFeatured,
      subjectSchedule: subjectSchedule ? JSON.stringify(subjectSchedule) : null,
      listPrice: listPrice || null,
      pricingBySize: pricingBySize && Object.keys(pricingBySize).length > 0 ? JSON.stringify(pricingBySize) : null,
      discountType: discountType || null,
      discountValue: discountType ? discountValue : null,
      updatedAt: new Date(),
      ...(includeRecordingEnabled ? { recordingEnabled: recordingEnabled !== undefined ? !!recordingEnabled : true } : {}),
      ...(includeRecordingExpiryDays ? { recordingExpiryDays: recordingExpiryDays !== undefined ? recordingExpiryDays : 28 } : {}),
      ...(includeRecordingMode ? { recordingMode: recordingMode !== undefined ? recordingMode : 'client' } : {}),
      ...(includeWhiteboardMode ? { whiteboardMode: whiteboardMode !== undefined ? whiteboardMode : 'screenshare' } : {}),
    };

    if (params?.id) {
      const updated = await db.update(bundles).set(values).where(eq(bundles.id, params.id)).returning();
      if (updated.length === 0) { set.status = 404; return { success: false, error: 'Bundle not found.' }; }
      return { success: true, bundle: serializeBundle(updated[0]) };
    }

    const inserted = await db.insert(bundles).values(values).returning();
    return { success: true, bundle: serializeBundle(inserted[0]) };
  } catch (err: any) {
    console.error('upsertBundle Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

function formatHourLabel(hour24: number): string {
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const suffix = hour24 < 12 ? 'AM' : 'PM';
  return `${h12}:00 ${suffix}`;
}

// Aggregates real per-batch weekly `availability` schedules into a Subject ×
// Time-Slot grid — one count per (subject, hour) = how many weekly session
// instances across all approved batches start in that hour, across all days.
// This is derived entirely from real `batches.availability` JSON, not a
// fabricated stat — no "traffic" concept is stored anywhere, it's computed
// fresh each request.
export async function getSubjectAvailabilityMatrix({ headers, set }: any) {
  try {
    await requireAdmin(headers);

    const rows = await db.select({
      subject: batches.subject,
      availability: batches.availability,
    }).from(batches).where(eq(batches.approved, true));

    const counts = new Map<string, Map<number, number>>();
    const hoursSeen = new Set<number>();

    for (const row of rows) {
      let parsed: Record<string, { enabled?: boolean; slots?: { from: string; to: string }[] }>;
      try {
        parsed = JSON.parse(row.availability || '{}');
      } catch {
        continue;
      }

      // A bundle can cover several subjects (e.g. "Physics, Chemistry"); credit
      // each subject in the denormalized label separately so the matrix reflects
      // real per-subject load rather than lumping combo bundles into one row.
      const subjectNames = row.subject.split(',').map((s) => s.trim()).filter(Boolean);

      for (const dayVal of Object.values(parsed)) {
        if (!dayVal?.enabled) continue;
        for (const slot of dayVal.slots || []) {
          const hour = parseInt((slot.from || '').split(':')[0], 10);
          if (isNaN(hour)) continue;
          hoursSeen.add(hour);
          for (const subject of subjectNames) {
            if (!counts.has(subject)) counts.set(subject, new Map());
            const subjectCounts = counts.get(subject)!;
            subjectCounts.set(hour, (subjectCounts.get(hour) || 0) + 1);
          }
        }
      }
    }

    const sortedHours = Array.from(hoursSeen).sort((a, b) => a - b);
    const timeSlots = sortedHours.map(formatHourLabel);
    const subjects = Array.from(counts.keys()).sort();

    const matrix = subjects.map((subject) => ({
      subject,
      counts: sortedHours.map((hour) => counts.get(subject)?.get(hour) || 0),
    }));

    return { success: true, timeSlots, matrix };
  } catch (err: any) {
    console.error('getSubjectAvailabilityMatrix Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Deleting a bundle used to just delete the bundle row and let the DB's
// `onDelete: 'set null'` FK null out batches.bundleId — which left every
// batch built from it (and their students, timetables, classes) sitting
// around alive as an orphaned "bundleless" batch, and left any studentRequests
// that had been assigned/purchased against it permanently flagged as
// "already covered" on course-selection even after the bundle (and its
// batch) no longer existed anywhere. Cascade the whole tree explicitly.
export async function deleteBundle({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const bundleId = params.id;

    await db.transaction(async (tx) => {
      const childBatches = await tx.select({ id: batches.id })
        .from(batches)
        .where(eq(batches.bundleId, bundleId));
      const batchIds = childBatches.map((b) => b.id);

      // Un-flag any studentRequests that pointed at this bundle (or a batch
      // about to be deleted) so course-selection stops reporting the subject
      // as "already covered" for something that no longer exists.
      const staleConditions = [eq(studentRequests.bundleId, bundleId)];
      if (batchIds.length > 0) staleConditions.push(inArray(studentRequests.assignedBatchId, batchIds));
      await tx.update(studentRequests)
        .set({ status: 'no_match', updatedAt: new Date() })
        .where(and(
          inArray(studentRequests.status, ['pending', 'assigned']),
          or(...staleConditions),
        ));

      if (batchIds.length > 0) {
        // classes/timetables/exams/inboxConversations key off batchId with no
        // DB-level FK (see schema.ts), so they don't cascade on their own and
        // must be deleted manually here. Deleting `classes` itself cascades
        // classRecordings/recordingIncidents/classParticipantSessions/
        // classEnrollments/messages/whiteboardEvents/polls(+pollSubmissions)
        // automatically via their own FK onDelete: 'cascade'.
        await tx.delete(exams).where(inArray(exams.batchId, batchIds));
        await tx.delete(classes).where(inArray(classes.batchId, batchIds));
        await tx.delete(timetables).where(inArray(timetables.batchId, batchIds));
        await tx.delete(inboxConversations).where(inArray(inboxConversations.batchId, batchIds));
        // batchStudents/courseRestrictions/payments cascade via FK to
        // batches.id; batchChangeRequests.batchId and
        // studentRequests.assignedBatchId null out via their own FK.
        await tx.delete(batches).where(inArray(batches.id, batchIds));
      }

      await tx.delete(bundles).where(eq(bundles.id, bundleId));
    });

    return { success: true };
  } catch (err: any) {
    console.error('deleteBundle Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// One-off backfill for (subject, grade) pairs missing a bundle — admin-
// triggered from the Bundles page, safe to run repeatedly (skips pairs that
// already have one).
export async function seedDefaultSubjectBundles({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const subjects = await db.select({ name: subjectOptions.name }).from(subjectOptions);
    const grades = await db.select({ name: gradeOptions.name }).from(gradeOptions);
    let created = 0;
    for (const s of subjects) {
      for (const g of grades) {
        const before = await db.select({ id: bundles.id }).from(bundles).where(eq(bundles.bundleType, 'individual'));
        await ensureDefaultSubjectBundle(s.name, g.name);
        const after = await db.select({ id: bundles.id }).from(bundles).where(eq(bundles.bundleType, 'individual'));
        if (after.length > before.length) created += 1;
      }
    }
    return { success: true, pairsChecked: subjects.length * grades.length, bundlesCreated: created };
  } catch (err: any) {
    console.error('seedDefaultSubjectBundles Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
