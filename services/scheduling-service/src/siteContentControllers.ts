import { db } from '../../shared/db';
import {
  testimonials, teamMembers, socialLinks, aboutValues, aboutCommitments, siteSettings, landingSections,
  contactSubmissions, faqs, resultEntries, galleryItems, blogPosts, siteAds, siteVideos, siteLinks, cohorts, batches, batchStudents,
} from '../../shared/schema';
import { eq, asc, desc, and, lte, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';
import { verifyTurnstileToken } from '../../shared/turnstile';
import { clientIp } from '../../shared/rateLimiter';
import { loadFormDef, validateAnswers, answersFromBody, notifyFormSubmission } from '../../shared/formSubmissions';

const LIST_TABLES = {
  testimonials,
  teamMembers,
  socialLinks,
  aboutValues,
  aboutCommitments,
  landingSections,
  faqs,
  results: resultEntries,
  gallery: galleryItems,
  blogPosts,
  ads: siteAds,
  videos: siteVideos,
  links: siteLinks,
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
async function signImageField<T extends { imageUrl: string | null }>(rows: T[]): Promise<T[]> {
  return Promise.all(
    rows.map(async (r) => (r.imageUrl && r.imageUrl.includes('/') ? { ...r, imageUrl: await signRecordingUrl(r.imageUrl) } : r)),
  );
}

const signTeamMemberImages = (rows: (typeof teamMembers.$inferSelect)[]) => signImageField(rows);

async function signCoverImages<T extends { coverUrl: string | null }>(rows: T[]): Promise<T[]> {
  return Promise.all(
    rows.map(async (r) => (r.coverUrl && r.coverUrl.includes('/') ? { ...r, coverUrl: await signRecordingUrl(r.coverUrl) } : r)),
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
    return {
      success: true,
      ...cached,
      teamMembers: await signTeamMemberImages(cached.teamMembers),
      results: await signImageField(cached.results),
      gallery: await signImageField(cached.gallery),
      ads: await signImageField(cached.ads),
    };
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
  const resultRows = await db.select().from(resultEntries).where(eq(resultEntries.isVisible, true)).orderBy(asc(resultEntries.sortOrder));
  const galleryRows = await db.select().from(galleryItems).where(eq(galleryItems.isVisible, true)).orderBy(asc(galleryItems.sortOrder));
  const adRows = await db.select().from(siteAds).where(eq(siteAds.isVisible, true)).orderBy(asc(siteAds.sortOrder));
  const videoRows = await db.select().from(siteVideos).where(eq(siteVideos.isVisible, true)).orderBy(asc(siteVideos.sortOrder));
  const linkRows = await db.select().from(siteLinks).where(eq(siteLinks.isVisible, true)).orderBy(asc(siteLinks.sortOrder));
  const settings = await loadSiteSettings();
  const data = {
    ads: adRows,
    videos: videoRows,
    links: linkRows,
    results: resultRows,
    gallery: galleryRows,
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
  return {
    success: true,
    ...data,
    teamMembers: await signTeamMemberImages(teamRows),
    results: await signImageField(resultRows),
    gallery: await signImageField(galleryRows),
    ads: await signImageField(adRows),
  };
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
  let out = body;
  if (typeof out?.imageUrl === 'string' && out.imageUrl) out = { ...out, imageUrl: normalizeImageUrl(out.imageUrl) };
  if (typeof out?.coverUrl === 'string' && out.coverUrl) out = { ...out, coverUrl: normalizeImageUrl(out.coverUrl) };
  return out;
}

function slugify(input: string): string {
  return input.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

// Blog rows: JSON-serialised dates arrive as strings, slugs must be url-safe.
function normalizeBlogBody(body: any) {
  const out = { ...body };
  if (typeof out.slug === 'string') out.slug = slugify(out.slug);
  if (!out.slug) {
    if (typeof out.title === 'string' && out.title.trim()) out.slug = slugify(out.title);
    else delete out.slug;
  }
  if (typeof out.publishedAt === 'string') {
    const d = new Date(out.publishedAt);
    out.publishedAt = Number.isNaN(d.getTime()) ? new Date() : d;
  }
  return out;
}

// These become href/src on a public page, so only real web addresses are allowed
// (no javascript: links), and videos must be something the site can embed.
function assertPublicUrls(type: string, body: any) {
  const bad = (message: string) => Object.assign(new Error(message), { status: 400 });
  for (const key of ['url', 'linkUrl', 'videoUrl']) {
    const v = body?.[key];
    if (!v) continue;
    if (key === 'linkUrl' && /^\/(?!\/)/.test(v)) continue; // internal page
    let host: string;
    try { const u = new URL(v); if (!/^https?:$/.test(u.protocol)) throw 0; host = u.hostname; } catch { throw bad('Enter a full web address starting with https://'); }
    if (key === 'videoUrl' && !/(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(host)) throw bad('Videos must be YouTube or Vimeo links.');
  }
}

function prepareBody(type: string, body: any) {
  if (type === 'ads' || type === 'videos' || type === 'links') assertPublicUrls(type, body);
  const withImages = normalizeBodyImageUrl(body);
  return type === 'blogPosts' ? normalizeBlogBody(withImages) : withImages;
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

// Admin-only - every row of every list table INCLUDING hidden ones (the public
// read filters isVisible=true, so an admin using it could never see, let alone
// un-hide, a hidden row). Same response shape as the public read minus grouping.
export async function getSiteContentAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const testimonialRows = await db.select().from(testimonials).orderBy(asc(testimonials.sortOrder));
    const teamRows = await db.select().from(teamMembers).orderBy(asc(teamMembers.sortOrder));
    const socialRows = await db.select().from(socialLinks).orderBy(asc(socialLinks.sortOrder));
    const valueRows = await db.select().from(aboutValues).orderBy(asc(aboutValues.sortOrder));
    const commitmentRows = await db.select().from(aboutCommitments).orderBy(asc(aboutCommitments.sortOrder));
    const sectionRows = await db.select().from(landingSections).orderBy(asc(landingSections.page), asc(landingSections.sortOrder));
    const faqRows = await db.select().from(faqs).orderBy(asc(faqs.sortOrder));
    const resultRows = await db.select().from(resultEntries).orderBy(asc(resultEntries.sortOrder));
    const galleryRows = await db.select().from(galleryItems).orderBy(asc(galleryItems.sortOrder));
    const blogRows = await db.select().from(blogPosts).orderBy(desc(blogPosts.publishedAt));
    const settings = await loadSiteSettings();
    return {
      success: true,
      ads: await signImageField(await db.select().from(siteAds).orderBy(asc(siteAds.sortOrder))),
      videos: await db.select().from(siteVideos).orderBy(asc(siteVideos.sortOrder)),
      links: await db.select().from(siteLinks).orderBy(asc(siteLinks.sortOrder)),
      results: await signImageField(resultRows),
      gallery: await signImageField(galleryRows),
      blogPosts: await signCoverImages(blogRows),
      testimonials: testimonialRows,
      teamMembers: await signTeamMemberImages(teamRows),
      socialLinks: socialRows,
      aboutValues: valueRows,
      aboutCommitments: commitmentRows,
      landingSections: sectionRows,
      faqs: faqRows,
      settings,
    };
  } catch (err: any) {
    console.error('getSiteContentAdmin Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = err.status || 500;
    return { success: false, error: err.message };
  }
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
    const values = prepareBody(type, body);
    if (type === 'blogPosts' && values.slug) {
      // Slugs are unique public URLs - suffix rather than 500 on a repeat title.
      const base = values.slug as string;
      for (let n = 2; (await db.select({ id: blogPosts.id }).from(blogPosts).where(eq(blogPosts.slug, values.slug)).limit(1)).length; n++) values.slug = `${base}-${n}`;
    }
    const inserted = await db.insert(table).values(values).returning();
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
    const updateData: Record<string, unknown> = prepareBody(type, body);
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
    // Admin-defined form (CMS): required fields + option membership + extra
    // answers. No definition row = the legacy checks above only.
    const formDef = await loadFormDef('contact');
    const answers = answersFromBody(body);
    let extraAnswers: Record<string, unknown> | null = null;
    if (formDef) {
      const check = validateAnswers(formDef, answers);
      if (!check.ok) {
        set.status = 400;
        return { success: false, error: check.error };
      }
      extraAnswers = Object.keys(check.extra).length ? check.extra : null;
    }
    await db.insert(contactSubmissions).values({ name, email, phone, subject, message, extraAnswers });
    notifyFormSubmission({ formKey: 'contact', def: formDef, answers, submitterName: name, submitterEmail: email });
    return { success: true };
  } catch (err: any) {
    console.error('submitContactForm Error:', err);
    set.status = 500;
    return { success: false, error: 'Failed to submit. Please try again.' };
  }
}

/** Public "call me back" form on the home page: a name and a number, shown in the same enquiry list. */
export async function requestCallback({ headers, body, set }: any) {
  const name = String(body?.name ?? '').trim().slice(0, 120);
  const phone = String(body?.phone ?? '').replace(/[\s-]/g, '');
  const bad = (error: string) => { set.status = 400; return { success: false, error }; };
  if (!name) return bad('Enter your name.');
  if (!/^(\+?91)?[6-9]\d{9}$/.test(phone)) return bad('Enter a 10-digit mobile number.');
  try {
    const captcha = await verifyTurnstileToken(body?.captchaToken, clientIp(headers));
    if (!captcha.success) return bad(captcha.error || 'Captcha verification failed.');
    await db.insert(contactSubmissions).values({ name, email: '', phone, subject: 'Callback request', message: 'Asked for a call back from the home page.' });
    return { success: true };
  } catch (err) {
    console.error('requestCallback Error:', err);
    set.status = 500;
    return { success: false, error: 'Could not send your request. Please try again.' };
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

// Public - published blog posts, newest first. Excludes `body` (list view only
// needs title/excerpt/cover); the full post is served by getBlogPostPublic.
export async function getBlogPostsPublic() {
  const rows = await db.select({
    id: blogPosts.id, slug: blogPosts.slug, title: blogPosts.title, coverUrl: blogPosts.coverUrl,
    excerpt: blogPosts.excerpt, publishedAt: blogPosts.publishedAt,
  }).from(blogPosts)
    .where(and(eq(blogPosts.isPublished, true), lte(blogPosts.publishedAt, new Date())))
    .orderBy(desc(blogPosts.publishedAt));
  return { success: true, posts: await signCoverImages(rows) };
}

export async function getBlogPostPublic({ params, set }: any) {
  const rows = await db.select().from(blogPosts)
    .where(and(eq(blogPosts.slug, params.slug), eq(blogPosts.isPublished, true), lte(blogPosts.publishedAt, new Date())))
    .limit(1);
  if (rows.length === 0) {
    set.status = 404;
    return { success: false, error: 'Post not found.' };
  }
  return { success: true, post: (await signCoverImages(rows))[0] };
}

// Public - the course/batch catalogue: active cohorts only, safe fields only
// (no schedule templates, recording settings or roster data). Per-cohort admin
// overrides live in `landing_sections` (page `catalogue`, key `cohort:<id>`):
// { hidden, featured, title, blurb, sortOrder }. Seats/start date are derived
// from the cohort's running sections (batches with no end date or one in the
// future).
export async function getCataloguePublic() {
  const cohortRows = await db.select({
    id: cohorts.id, name: cohorts.name, grade: cohorts.grade, subjects: cohorts.subjects,
    fee: cohorts.fee, description: cohorts.description,
  }).from(cohorts).where(eq(cohorts.isActive, true)).orderBy(asc(cohorts.name));

  const overrideRows = await db.select().from(landingSections).where(eq(landingSections.page, 'catalogue'));
  const overrides = new Map<string, any>();
  for (const r of overrideRows) if (r.sectionKey.startsWith('cohort:')) overrides.set(r.sectionKey.slice(7), r.payload);

  const sectionRows = await db.select({
    cohortId: batches.cohortId,
    startDate: batches.startDate,
    endDate: batches.endDate,
    maxStudents: batches.maxStudents,
    enrolled: sql<number>`(select count(*)::int from ${batchStudents} where ${batchStudents.batchId} = ${batches.id})`,
  }).from(batches);

  const now = Date.now();
  const items = cohortRows.map((c) => {
    const o = overrides.get(c.id) ?? {};
    const running = sectionRows.filter((b) => b.cohortId === c.id && (!b.endDate || b.endDate.getTime() > now));
    const upcoming = running.map((b) => b.startDate).filter((d): d is Date => !!d && d.getTime() >= now).sort((a, b) => a.getTime() - b.getTime());
    const seatsLeft = running.length ? running.reduce((sum, b) => sum + Math.max(0, (b.maxStudents ?? 0) - (b.enrolled ?? 0)), 0) : null;
    let subjects: string[] = [];
    try { subjects = JSON.parse(c.subjects || '[]'); } catch { /* malformed template - show none */ }
    return {
      id: c.id,
      name: (o.title as string) || c.name,
      grade: c.grade,
      subjects,
      fee: c.fee,
      description: (o.blurb as string) || c.description,
      startDate: upcoming[0] ?? null,
      seatsLeft,
      featured: !!o.featured,
      hidden: !!o.hidden,
      sortOrder: typeof o.sortOrder === 'number' ? o.sortOrder : 0,
    };
  }).filter((i) => !i.hidden)
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map(({ hidden: _h, sortOrder: _s, ...rest }) => rest);
  return { success: true, items };
}
