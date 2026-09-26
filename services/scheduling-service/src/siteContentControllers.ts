import { db } from '../../shared/db';
import {
  testimonials, teamMembers, socialLinks, aboutValues, aboutCommitments, siteSettings, landingSections,
  contactSubmissions, faqs,
} from '../../shared/schema';
import { eq, asc, desc } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';
import { verifyTurnstileToken } from '../../shared/turnstile';
import { clientIp } from '../../shared/rateLimiter';

const LIST_TABLES = {
  testimonials,
  teamMembers,
  socialLinks,
  aboutValues,
  aboutCommitments,
  landingSections,
  faqs,
} as const;

type ListType = keyof typeof LIST_TABLES;

function isListType(t: string): t is ListType {
  return t in LIST_TABLES;
}

// Public - landing fetches this fresh on every page load (no client-side cache),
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
// images - stored as the raw object path/public-form URL, signed to a real
// fetchable URL only when actually served to a client (same pattern as
// exam-service's signQuestionImages). Signed fresh on every response, even
// when the surrounding list cache hits, so a cached response never serves an
// already-expired signed URL.
//
// A real uploaded object path always looks like `folder/timestamp-filename`
// (see generateUploadUrl) and so always contains a `/`. Landing's seed data
// stores a few members with a bare static-asset key instead (e.g.
// "faculty-founder", resolved client-side via a local PHOTO_MAP against a
// bundled Next.js image) - those never exist in Storage, so signing them
// would just fail and null out the photo. Skip signing anything without a
// `/`, pass it through as-is instead.
async function signTeamMemberImages(rows: (typeof teamMembers.$inferSelect)[]) {
  return Promise.all(
    rows.map(async (r) => (r.imageUrl && r.imageUrl.includes('/') ? { ...r, imageUrl: await signRecordingUrl(r.imageUrl) } : r)),
  );
}

// Admin can hide any row (isVisible=false) without deleting it - the public
// read only ever returns visible rows, hidden ones stay editable in the
// admin panel via the generic /admin/site-content/:type endpoints below.
function groupLandingSections(rows: (typeof landingSections.$inferSelect)[]) {
  const byPage: Record<string, Record<string, unknown>> = {};
  for (const row of rows) {
    (byPage[row.page] ??= {})[row.sectionKey] = row.payload;
  }
  return byPage;
}

export async function getSiteContent() {
  const now = Date.now();
  if (cachedSiteContent && (now - cachedSiteContent.timestamp) < SITE_CONTENT_CACHE_TTL_MS) {
    const cached = cachedSiteContent.data as any;
    return { success: true, ...cached, teamMembers: await signTeamMemberImages(cached.teamMembers) };
  }
  // Sequential, not Promise.all - matches optionsControllers.getAllOptions's
  // pattern rather than firing 7 queries at once against the small (max: 3)
  // per-service pool each cache-miss.
  const testimonialRows = await db.select().from(testimonials).where(eq(testimonials.isVisible, true)).orderBy(asc(testimonials.sortOrder));
  const teamRows = await db.select().from(teamMembers).where(eq(teamMembers.isVisible, true)).orderBy(asc(teamMembers.sortOrder));
  const socialRows = await db.select().from(socialLinks).where(eq(socialLinks.isVisible, true)).orderBy(asc(socialLinks.sortOrder));
  const valueRows = await db.select().from(aboutValues).where(eq(aboutValues.isVisible, true)).orderBy(asc(aboutValues.sortOrder));
  const commitmentRows = await db.select().from(aboutCommitments).where(eq(aboutCommitments.isVisible, true)).orderBy(asc(aboutCommitments.sortOrder));
  const sectionRows = await db.select().from(landingSections).where(eq(landingSections.isVisible, true)).orderBy(asc(landingSections.sortOrder));
  const faqRows = await db.select().from(faqs).where(eq(faqs.isVisible, true)).orderBy(asc(faqs.sortOrder));
  const settings = await loadSiteSettings();
  const data = {
    testimonials: testimonialRows,
    teamMembers: teamRows,
    socialLinks: socialRows,
    aboutValues: valueRows,
    aboutCommitments: commitmentRows,
    sections: groupLandingSections(sectionRows),
    faqs: faqRows,
    settings,
  };
  cachedSiteContent = { timestamp: now, data };
  return { success: true, ...data, teamMembers: await signTeamMemberImages(teamRows) };
}

// A team member's imageUrl reaches the admin edit form already signed
// (signTeamMemberImages, above) - editing any OTHER field and saving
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

// Admin-only - create a row in one of the site-content list tables.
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

// Admin-only - patch a row in one of the site-content list tables.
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

// Admin-only - remove a row from one of the site-content list tables.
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

// Admin-only - upsert the single site_settings row (contact/mission/map fields).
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

// Public - landing's /contact form. No auth, no rate limiting beyond what the
// gateway already applies to public endpoints - this is a low-stakes lead
// form, not a payment/account action.
export async function submitContactForm({ headers, body, set }: any) {
  try {
    const { name, email, phone, subject, message, captchaToken } = body ?? {};
    if (!name || !email || !message) {
      set.status = 400;
      return { success: false, error: 'name, email, and message are required.' };
    }
    const captcha = await verifyTurnstileToken(captchaToken, clientIp(headers));
    if (!captcha.success) {
      set.status = 400;
      return { success: false, error: captcha.error || 'Captcha verification failed.' };
    }
    await db.insert(contactSubmissions).values({ name, email, phone, subject, message });
    return { success: true };
  } catch (err: any) {
    console.error('submitContactForm Error:', err);
    set.status = 500;
    return { success: false, error: 'Failed to submit. Please try again.' };
  }
}

// Admin-only - list submissions, newest first.
export async function listContactSubmissionsAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(contactSubmissions).orderBy(desc(contactSubmissions.createdAt));
    return { success: true, submissions: rows };
  } catch (err: any) {
    console.error('listContactSubmissionsAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = err.status || 500;
    return { success: false, error: err.message };
  }
}

// Admin-only - flip a submission to READ once it's been looked at.
export async function markContactSubmissionReadAdmin({ params, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const updated = await db
      .update(contactSubmissions)
      .set({ status: 'READ' })
      .where(eq(contactSubmissions.id, params.id))
      .returning();
    if (updated.length === 0) { set.status = 404; return { success: false, error: 'Submission not found.' }; }
    return { success: true, submission: updated[0] };
  } catch (err: any) {
    console.error('markContactSubmissionReadAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = err.status || 500;
    return { success: false, error: err.message };
  }
}

// Admin-only - same signed-upload-URL flow as exam-service's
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
