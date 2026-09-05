import { db } from '../../shared/db';
import {
  testimonials, teamMembers, socialLinks, aboutValues, aboutCommitments, siteSettings,
} from '../../shared/schema';
import { eq, asc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';

const LIST_TABLES = {
  testimonials,
  teamMembers,
  socialLinks,
  aboutValues,
  aboutCommitments,
} as const;

type ListType = keyof typeof LIST_TABLES;

function isListType(t: string): t is ListType {
  return t in LIST_TABLES;
}

// Public — landing fetches this fresh on every page load (no client-side cache),
// so this in-module cache exists only to absorb concurrent/rapid page loads
// hitting the service, not to make the frontend see stale data. Same shape as
// optionsControllers.getAllOptions.
let cachedSiteContent: { timestamp: number; data: Record<string, unknown> } | null = null;
const SITE_CONTENT_CACHE_TTL_MS = 30_000;

async function loadSiteSettings() {
  const rows = await db.select().from(siteSettings).where(eq(siteSettings.id, 'default')).limit(1);
  if (rows[0]) return rows[0];
  const inserted = await db.insert(siteSettings).values({ id: 'default' }).onConflictDoNothing().returning();
  if (inserted[0]) return inserted[0];
  const retry = await db.select().from(siteSettings).where(eq(siteSettings.id, 'default')).limit(1);
  return retry[0] ?? null;
}

function invalidateSiteContentCache() {
  cachedSiteContent = null;
}

// Team photos live in the same private bucket as recordings/exam-question
// images — stored as the raw object path/public-form URL, signed to a real
// fetchable URL only when actually served to a client (same pattern as
// exam-service's signQuestionImages). Signed fresh on every response, even
// when the surrounding list cache hits, so a cached response never serves an
// already-expired signed URL.
async function signTeamMemberImages(rows: (typeof teamMembers.$inferSelect)[]) {
  return Promise.all(
    rows.map(async (r) => (r.imageUrl ? { ...r, imageUrl: await signRecordingUrl(r.imageUrl) } : r)),
  );
}

export async function getSiteContent() {
  const now = Date.now();
  if (cachedSiteContent && (now - cachedSiteContent.timestamp) < SITE_CONTENT_CACHE_TTL_MS) {
    const cached = cachedSiteContent.data as any;
    return { success: true, ...cached, teamMembers: await signTeamMemberImages(cached.teamMembers) };
  }
  // Sequential, not Promise.all — matches optionsControllers.getAllOptions's
  // pattern rather than firing 6 queries at once against the small (max: 3)
  // per-service pool each cache-miss.
  const testimonialRows = await db.select().from(testimonials).orderBy(asc(testimonials.sortOrder));
  const teamRows = await db.select().from(teamMembers).orderBy(asc(teamMembers.sortOrder));
  const socialRows = await db.select().from(socialLinks).orderBy(asc(socialLinks.sortOrder));
  const valueRows = await db.select().from(aboutValues).orderBy(asc(aboutValues.sortOrder));
  const commitmentRows = await db.select().from(aboutCommitments).orderBy(asc(aboutCommitments.sortOrder));
  const settings = await loadSiteSettings();
  const data = {
    testimonials: testimonialRows,
    teamMembers: teamRows,
    socialLinks: socialRows,
    aboutValues: valueRows,
    aboutCommitments: commitmentRows,
    settings,
  };
  cachedSiteContent = { timestamp: now, data };
  return { success: true, ...data, teamMembers: await signTeamMemberImages(teamRows) };
}

// A team member's imageUrl reaches the admin edit form already signed
// (signTeamMemberImages, above) — editing any OTHER field and saving
// round-trips that signed, hour-lived URL straight back into the payload
// untouched. Storing that verbatim would silently expire the photo in an
// hour. Strip it back to the stable public form before it's ever persisted.
function normalizeImageUrl(url: unknown): string | undefined {
  if (typeof url !== 'string' || !url) return undefined;
  const clean = url.split('?')[0];
  return clean.includes('/object/sign/') ? clean.replace('/object/sign/', '/object/public/') : clean;
}

function normalizeBodyImageUrl(body: any) {
  if (typeof body?.imageUrl === 'string' && body.imageUrl) {
    return { ...body, imageUrl: normalizeImageUrl(body.imageUrl) };
  }
  return body;
}

async function requireAdmin(headers: any) {
  const admin = await verifyToken(headers['authorization']);
  if (!admin.roles.includes('ADMIN')) {
    const err: any = new Error('Forbidden: Admin only.');
    err.status = 403;
    throw err;
  }
  return admin;
}

// Admin-only — create a row in one of the site-content list tables.
export async function createSiteContentItem({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const type = params.type;
    if (!isListType(type)) {
      set.status = 400;
      return { success: false, error: `Unknown site-content type: ${type}` };
    }
    const table = LIST_TABLES[type];
    const inserted = await db.insert(table).values(normalizeBodyImageUrl(body)).returning();
    invalidateSiteContentCache();
    return { success: true, item: inserted[0] };
  } catch (err: any) {
    console.error('createSiteContentItem Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = err.status || 500;
    return { success: false, error: err.message };
  }
}

// Admin-only — patch a row in one of the site-content list tables.
export async function updateSiteContentItem({ params, body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const type = params.type;
    if (!isListType(type)) {
      set.status = 400;
      return { success: false, error: `Unknown site-content type: ${type}` };
    }
    const table = LIST_TABLES[type];
    const updateData: Record<string, unknown> = normalizeBodyImageUrl(body);
    if ('updatedAt' in table) updateData.updatedAt = new Date();
    const updated = await db.update(table).set(updateData).where(eq((table as any).id, params.id)).returning();
    if (updated.length === 0) { set.status = 404; return { success: false, error: 'Item not found.' }; }
    invalidateSiteContentCache();
    return { success: true, item: updated[0] };
  } catch (err: any) {
    console.error('updateSiteContentItem Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = err.status || 500;
    return { success: false, error: err.message };
  }
}

// Admin-only — remove a row from one of the site-content list tables.
export async function deleteSiteContentItem({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const type = params.type;
    if (!isListType(type)) {
      set.status = 400;
      return { success: false, error: `Unknown site-content type: ${type}` };
    }
    const table = LIST_TABLES[type];
    await db.delete(table).where(eq((table as any).id, params.id));
    invalidateSiteContentCache();
    return { success: true };
  } catch (err: any) {
    console.error('deleteSiteContentItem Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = err.status || 500;
    return { success: false, error: err.message };
  }
}

// Admin-only — upsert the single site_settings row (contact/mission/map fields).
export async function updateSiteSettingsAdmin({ body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    await loadSiteSettings(); // ensure the 'default' row exists before updating it
    const updated = await db
      .update(siteSettings)
      .set({ ...body, updatedAt: new Date(), updatedBy: admin.id })
      .where(eq(siteSettings.id, 'default'))
      .returning();
    invalidateSiteContentCache();
    return { success: true, settings: updated[0] };
  } catch (err: any) {
    console.error('updateSiteSettingsAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = err.status || 500;
    return { success: false, error: err.message };
  }
}

// Admin-only — same signed-upload-URL flow as exam-service's
// generateExamImageUploadUrl, reusing the shared generateUploadUrl helper.
export async function generateSiteContentImageUploadUrl({ body, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const { fileName } = body;
    if (!fileName) {
      set.status = 400;
      return { success: false, error: 'fileName is required.' };
    }
    const uploadData = await generateUploadUrl(fileName, 'site-content-images');
    if (!uploadData) {
      set.status = 500;
      return { success: false, error: 'Failed to generate upload URL.' };
    }
    return { success: true, ...uploadData };
  } catch (err: any) {
    console.error('generateSiteContentImageUploadUrl Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = err.status || 500;
    return { success: false, error: err.message };
  }
}
