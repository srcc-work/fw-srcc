import { and, asc, count, desc, eq, ilike, lte, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../shared/db';
import { admins, leadNotes, leads, users } from '../../shared/schema';
import { emailAddress, HttpError, oneOf, optionalDate, paging, phoneNumber, requiredText, route, searchPattern, text, todayIST } from './http';

export const LEAD_STAGES = ['NEW', 'CONTACTED', 'VISIT', 'APPLIED', 'JOINED', 'LOST'] as const;
export const LEAD_SOURCES = ['WEBSITE', 'WALK_IN', 'PHONE', 'REFERRAL', 'SOCIAL', 'OTHER'] as const;
const CLOSED = ['JOINED', 'LOST'];

/** Turns unread website messages into enquiries. One statement, so two people opening the page cannot import twice. */
export async function pullWebsiteEnquiries() {
  await db.execute(sql`
    WITH fresh AS (
      UPDATE contact_submissions SET status = 'READ' WHERE status = 'NEW'
      RETURNING id, name, phone, email, subject, created_at,
        message || coalesce((SELECT E'\\n' || string_agg(key || ': ' || value, E'\\n') FROM jsonb_each_text(extra_answers)), '') AS message
    ), added AS (
      INSERT INTO leads (full_name, phone, email, interest, source, contact_submission_id, created_at)
      SELECT name, NULLIF(phone, ''), NULLIF(email, ''), subject, 'WEBSITE', id, created_at FROM fresh
      ON CONFLICT (contact_submission_id) DO NOTHING RETURNING id, contact_submission_id
    )
    INSERT INTO lead_notes (lead_id, body, created_at)
    SELECT a.id, f.message, f.created_at FROM added a JOIN fresh f ON f.id = a.contact_submission_id`);
}

const followUpDue = () => and(lte(leads.followUpOn, todayIST()), notInArray(leads.stage, CLOSED));

export async function leadCounts() {
  await pullWebsiteEnquiries();
  const [fresh, due] = await Promise.all([
    db.select({ n: count() }).from(leads).where(eq(leads.stage, 'NEW')),
    db.select({ n: count() }).from(leads).where(followUpDue()),
  ]);
  return { newLeads: Number(fresh[0].n), followUpsDue: Number(due[0].n) };
}

export const listLeads = route(['ADMIN'], async ({ query }) => {
  await pullWebsiteEnquiries();
  const { limit, offset } = paging(query);
  const like = searchPattern(query.q);
  const base: (SQL | undefined)[] = [
    like ? or(ilike(leads.fullName, like), ilike(leads.phone, like), ilike(leads.email, like), ilike(leads.interest, like)) : undefined,
    query.source ? eq(leads.source, oneOf(query.source, LEAD_SOURCES, 'Source')) : undefined,
    query.due === '1' ? followUpDue() : undefined,
    query.id ? eq(leads.id, query.id) : undefined,
  ];
  const where = and(...base, query.stage ? eq(leads.stage, oneOf(query.stage, LEAD_STAGES, 'Stage')) : undefined);
  const [rows, [{ n }], stages, due, owners] = await Promise.all([
    db.select({
      id: leads.id, fullName: leads.fullName, phone: leads.phone, email: leads.email, grade: leads.grade, interest: leads.interest,
      source: leads.source, stage: leads.stage, ownerId: leads.ownerId, ownerName: users.fullName, followUpOn: leads.followUpOn,
      lostReason: leads.lostReason, createdAt: leads.createdAt,
    }).from(leads).leftJoin(users, eq(users.id, leads.ownerId)).where(where)
      .orderBy(query.due === '1' ? asc(leads.followUpOn) : desc(leads.createdAt), asc(leads.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(leads).where(where),
    db.select({ stage: leads.stage, n: count() }).from(leads).where(and(...base)).groupBy(leads.stage),
    db.select({ n: count() }).from(leads).where(followUpDue()),
    db.select({ id: users.id, name: users.fullName }).from(admins).innerJoin(users, eq(users.id, admins.id)).orderBy(asc(users.fullName)),
  ]);
  return { leads: rows, total: Number(n), stageCounts: Object.fromEntries(stages.map((s) => [s.stage, Number(s.n)])), followUpsDue: Number(due[0].n), owners };
});

async function fields(body: any) {
  const phone = phoneNumber(body.phone), email = emailAddress(body.email);
  if (!phone && !email) throw new HttpError(400, 'Add a phone number or an email, so the office can get back to them.');
  const stage = oneOf(body.stage || 'NEW', LEAD_STAGES, 'Stage');
  const ownerId = text(body.ownerId, 'Owner');
  if (ownerId && !(await db.select({ id: admins.id }).from(admins).where(eq(admins.id, ownerId))).length) throw new HttpError(400, 'Choose an owner from the list.');
  return {
    fullName: requiredText(body.fullName, 'Name', 120), phone, email, stage, ownerId,
    grade: text(body.grade, 'Class', { max: 40 }), interest: text(body.interest, 'Interested in', { max: 200 }),
    source: oneOf(body.source, LEAD_SOURCES, 'Source'),
    followUpOn: CLOSED.includes(stage) ? null : optionalDate(body.followUpOn, 'Follow-up date'),
    lostReason: stage === 'LOST' ? requiredText(body.lostReason, 'Reason it was lost', 200) : null,
  };
}

export const createLead = route(['ADMIN'], async ({ body, user }) => {
  const values = await fields(body);
  if (values.phone && body.allowDuplicate !== true) {
    const [same] = await db.select({ name: leads.fullName }).from(leads).where(and(eq(leads.phone, values.phone), notInArray(leads.stage, CLOSED))).limit(1);
    if (same) throw new HttpError(409, `${same.name} already has an open enquiry with this number.`);
  }
  const note = text(body.note, 'Note', { max: 1000 });
  const lead = await db.transaction(async (tx) => {
    const [row] = await tx.insert(leads).values(values).returning();
    if (note) await tx.insert(leadNotes).values({ leadId: row.id, body: note, authorId: user.id });
    return row;
  });
  return { lead };
});

export const updateLead = route(['ADMIN'], async ({ params, body }) => {
  const [lead] = await db.update(leads).set({ ...(await fields(body)), updatedAt: new Date() }).where(eq(leads.id, params.id)).returning();
  if (!lead) throw new HttpError(404, 'Enquiry not found.');
  return { lead };
});

/** Moves an enquiry along without opening the full form. */
export const moveLead = route(['ADMIN'], async ({ params, body }) => {
  const stage = oneOf(body.stage, LEAD_STAGES, 'Stage');
  const [lead] = await db.update(leads).set({
    stage, updatedAt: new Date(),
    lostReason: stage === 'LOST' ? requiredText(body.lostReason, 'Reason it was lost', 200) : null,
    ...(CLOSED.includes(stage) ? { followUpOn: null } : {}),
  }).where(eq(leads.id, params.id)).returning();
  if (!lead) throw new HttpError(404, 'Enquiry not found.');
  return { lead };
});

export const deleteLead = route(['ADMIN'], async ({ params }) => {
  const gone = await db.delete(leads).where(eq(leads.id, params.id)).returning({ id: leads.id });
  if (!gone.length) throw new HttpError(404, 'Enquiry not found.');
  return {};
});

export const listLeadNotes = route(['ADMIN'], async ({ params }) => ({
  notes: await db.select({ id: leadNotes.id, body: leadNotes.body, createdAt: leadNotes.createdAt, authorName: users.fullName })
    .from(leadNotes).leftJoin(users, eq(users.id, leadNotes.authorId)).where(eq(leadNotes.leadId, params.id)).orderBy(desc(leadNotes.createdAt)).limit(200),
}));

export const addLeadNote = route(['ADMIN'], async ({ params, body, user }) => {
  const note = requiredText(body.body, 'Note', 1000);
  const followUpOn = optionalDate(body.followUpOn, 'Next follow-up');
  await db.transaction(async (tx) => {
    const [lead] = await tx.select({ stage: leads.stage }).from(leads).where(eq(leads.id, params.id)).for('update');
    if (!lead) throw new HttpError(404, 'Enquiry not found.');
    if (followUpOn && CLOSED.includes(lead.stage)) throw new HttpError(400, 'This enquiry is closed. Move it to an open stage before planning a follow-up.');
    await tx.insert(leadNotes).values({ leadId: params.id, body: note, authorId: user.id });
    // Writing the first note means somebody has spoken to them.
    await tx.update(leads).set({ updatedAt: new Date(), followUpOn, ...(lead.stage === 'NEW' ? { stage: 'CONTACTED' } : {}) }).where(eq(leads.id, params.id));
  });
  return {};
});
