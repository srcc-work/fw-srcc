import { db } from '../../shared/db';
import { recommendationSettings } from '../../shared/schema';
import { eq } from 'drizzle-orm';
import { requireAdmin } from './bundleControllers';
import type { RecommendationAlgoSettings } from './bundleControllers';
import { DEFAULT_RECOMMENDATION_SETTINGS } from './bundleControllers';

// Reads the single settings row (creating the default row on first read if the
// migration's seed insert somehow didn't happen) — used by getCourseSelectionData
// on every request, so this stays a cheap single-row lookup, not a join.
export async function getRecommendationSettings(): Promise<RecommendationAlgoSettings> {
  const rows = await db.select().from(recommendationSettings).where(eq(recommendationSettings.id, 'default')).limit(1);
  if (rows.length === 0) {
    await db.insert(recommendationSettings).values({ id: 'default' }).onConflictDoNothing();
    return DEFAULT_RECOMMENDATION_SETTINGS;
  }
  const r = rows[0];
  return {
    valueMultiplierWeight: r.valueMultiplierWeight,
    coverageWeight: r.coverageWeight,
    bonusSubjectWeight: r.bonusSubjectWeight,
    maxBonusSubjectsCounted: r.maxBonusSubjectsCounted,
    maxRecommendations: r.maxRecommendations,
    enableVirtualPacks: r.enableVirtualPacks,
    maxVirtualBonusSubjects: r.maxVirtualBonusSubjects,
  };
}

export async function getRecommendationSettingsAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const settings = await getRecommendationSettings();
    return { success: true, settings };
  } catch (err: any) {
    console.error('getRecommendationSettingsAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

const BOUNDS = {
  valueMultiplierWeight: [0, 200],
  coverageWeight: [0, 200],
  bonusSubjectWeight: [0, 100],
  maxBonusSubjectsCounted: [0, 10],
  maxRecommendations: [1, 10],
  maxVirtualBonusSubjects: [0, 5],
} as const;

export async function updateRecommendationSettingsAdmin({ body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const values: Record<string, any> = {};
    for (const key of Object.keys(BOUNDS) as (keyof typeof BOUNDS)[]) {
      if (body[key] === undefined) continue;
      const [min, max] = BOUNDS[key];
      const n = Number(body[key]);
      if (!Number.isFinite(n) || n < min || n > max) {
        set.status = 400;
        return { success: false, error: `${key} must be a number between ${min} and ${max}.` };
      }
      values[key] = Math.round(n);
    }
    if (body.enableVirtualPacks !== undefined) {
      values.enableVirtualPacks = !!body.enableVirtualPacks;
    }
    if (Object.keys(values).length === 0) {
      set.status = 400;
      return { success: false, error: 'No valid settings provided.' };
    }
    values.updatedAt = new Date();

    await db.insert(recommendationSettings).values({ id: 'default', ...values }).onConflictDoUpdate({
      target: recommendationSettings.id,
      set: values,
    });
    const settings = await getRecommendationSettings();
    return { success: true, settings };
  } catch (err: any) {
    console.error('updateRecommendationSettingsAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
