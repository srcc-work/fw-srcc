import { and, asc, count, desc, eq, gt, ilike, isNotNull, max, ne, or, sql } from 'drizzle-orm';
import { db } from '../../shared/db';
import { isGmailConfigured } from '../../shared/email/gmailClient';
import { createNotification } from '../../shared/notificationHelper';
import {
  academicSessions, batches, batchStudents, classes, cohorts, doubts, emailLogs, exams, faceProfiles, feeInstallments, feePlans, ideas, ideaVotes, notices,
  studentProfiles, submissions, teacherPayoutDetails, teachers, teachingPlans, topics, users, whatsappContacts, whatsappMessages,
} from '../../shared/schema';
import { isWhatsAppConfigured } from '../../shared/whatsapp';
import { HttpError, oneOf, paging, requiredText, route, searchPattern, text } from './http';
import { isTestModeConfigured } from './razorpay';

export const IDEA_AREAS = ['CLASSES', 'TESTS', 'FEES', 'MESSAGES', 'REPORTS', 'LIBRARY', 'WEBSITE', 'OTHER'] as const;
const IDEA_STATUSES = ['NEW', 'PLANNED', 'BUILDING', 'RELEASED', 'DECLINED'] as const;
const EVERYONE = ['ADMIN', 'TEACHER', 'STUDENT'] as const;
const DAILY_IDEAS = 10;

const votesOf = sql<number>`(select count(*) from idea_votes v where v.idea_id = ${ideas.id})`.mapWith(Number);

// --- Ideas and roadmap -------------------------------------------------------------------
export const listIdeas = route([...EVERYONE], async ({ user, query }) => {
  const { limit, offset } = paging(query);
  const admin = user.roles.includes('ADMIN');
  const like = searchPattern(query.q);
  const base = and(
    like ? or(ilike(ideas.title, like), ilike(ideas.details, like)) : undefined,
    query.area ? eq(ideas.area, oneOf(query.area, IDEA_AREAS, 'Area')) : undefined,
    query.mine === '1' ? eq(ideas.authorId, user.id) : undefined,
  );
  const where = and(base, query.status ? eq(ideas.status, oneOf(query.status, IDEA_STATUSES, 'Status')) : undefined);
  const [rows, [{ n }], byStatus] = await Promise.all([
    db.select({
      id: ideas.id, title: ideas.title, details: ideas.details, area: ideas.area, status: ideas.status, reply: ideas.reply, targetMonth: ideas.targetMonth,
      releaseNote: ideas.releaseNote, releasedAt: ideas.releasedAt, createdAt: ideas.createdAt, authorId: ideas.authorId, authorName: users.fullName,
      votes: votesOf, voted: sql<boolean>`exists (select 1 from idea_votes v where v.idea_id = ${ideas.id} and v.user_id = ${user.id})`,
    }).from(ideas).leftJoin(users, eq(users.id, ideas.authorId)).where(where)
      .orderBy(...(query.sort === 'new' ? [desc(ideas.createdAt)] : [desc(votesOf), desc(ideas.createdAt)]), asc(ideas.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(ideas).where(where),
    db.select({ status: ideas.status, n: count() }).from(ideas).where(base).groupBy(ideas.status),
  ]);
  return {
    // Students and teachers see which ideas are theirs, never who else wrote one.
    ideas: rows.map(({ authorId, authorName, ...i }) => ({ ...i, mine: authorId === user.id, authorName: admin ? authorName : null })),
    total: Number(n), statusCounts: Object.fromEntries(byStatus.map((s) => [s.status, Number(s.n)])),
  };
});

const ideaText = (body: any) => ({ title: requiredText(body.title, 'Title', 120), details: text(body.details, 'Details', { max: 2000 }), area: oneOf(body.area, IDEA_AREAS, 'Area') });

function planFields(body: any, before?: typeof ideas.$inferSelect) {
  const status = oneOf(body.status || 'NEW', IDEA_STATUSES, 'Status');
  const targetMonth = text(body.targetMonth, 'Planned for');
  if (targetMonth && !/^20\d\d-(0[1-9]|1[0-2])$/.test(targetMonth)) throw new HttpError(400, 'Planned for must be a month.');
  return {
    status, targetMonth, reply: text(body.reply, 'Reply', { max: 1000 }),
    releaseNote: status === 'RELEASED' ? requiredText(body.releaseNote, 'What changed', 1000) : null,
    releasedAt: status === 'RELEASED' ? before?.releasedAt ?? new Date() : null,
  };
}

export const createIdea = route([...EVERYONE], async ({ body, user }) => {
  const admin = user.roles.includes('ADMIN');
  const values = { ...ideaText(body), ...(admin ? planFields(body) : {}), authorId: user.id };
  if (!admin) {
    const [{ n }] = await db.select({ n: count() }).from(ideas).where(and(eq(ideas.authorId, user.id), gt(ideas.createdAt, sql`now() - interval '1 day'`)));
    if (Number(n) >= DAILY_IDEAS) throw new HttpError(429, 'You have sent a lot of ideas today. Please send more tomorrow.');
  }
  const idea = await db.transaction(async (tx) => {
    const [row] = await tx.insert(ideas).values(values).returning();
    await tx.insert(ideaVotes).values({ ideaId: row.id, userId: user.id });
    return row;
  });
  return { idea: { id: idea.id } };
});

export const updateIdea = route([...EVERYONE], async ({ params, body, user }) => {
  const [before] = await db.select().from(ideas).where(eq(ideas.id, params.id));
  if (!before) throw new HttpError(404, 'Idea not found.');
  const admin = user.roles.includes('ADMIN');
  if (!admin && before.authorId !== user.id) throw new HttpError(403, 'You can only change your own ideas.');
  if (!admin && before.status !== 'NEW') throw new HttpError(409, 'The office has already picked this up, so it can no longer be changed.');
  const [idea] = await db.update(ideas).set({ ...ideaText(body), ...(admin ? planFields(body, before) : {}) }).where(eq(ideas.id, params.id)).returning();
  if (idea.status !== before.status && idea.authorId && idea.authorId !== user.id) {
    const now: Record<string, string> = { NEW: 'is back in the list', PLANNED: 'is planned', BUILDING: 'is being built', RELEASED: 'is ready to use', DECLINED: 'will not be built for now' };
    await createNotification({ userId: idea.authorId, category: 'SYSTEM', type: 'IDEA_UPDATED', title: `Your idea ${now[idea.status]}`, message: idea.reply || idea.releaseNote || idea.title, metadata: { url: '/ideas' } });
  }
  return { idea: { id: idea.id, status: idea.status } };
});

export const deleteIdea = route([...EVERYONE], async ({ params, user }) => {
  const own = user.roles.includes('ADMIN') ? undefined : and(eq(ideas.authorId, user.id), eq(ideas.status, 'NEW'));
  if (!(await db.delete(ideas).where(and(eq(ideas.id, params.id), own)).returning({ id: ideas.id })).length) throw new HttpError(404, 'Idea not found, or the office has already picked it up.');
  return {};
});

export const voteIdea = route([...EVERYONE], async ({ params, body, user }) => {
  const [idea] = await db.select({ status: ideas.status }).from(ideas).where(eq(ideas.id, params.id));
  if (!idea) throw new HttpError(404, 'Idea not found.');
  if (['RELEASED', 'DECLINED'].includes(idea.status)) throw new HttpError(409, 'Voting has closed for this idea.');
  if (body.voted === true) await db.insert(ideaVotes).values({ ideaId: params.id, userId: user.id }).onConflictDoNothing();
  else await db.delete(ideaVotes).where(and(eq(ideaVotes.ideaId, params.id), eq(ideaVotes.userId, user.id)));
  const [{ n }] = await db.select({ n: count() }).from(ideaVotes).where(eq(ideaVotes.ideaId, params.id));
  return { votes: Number(n), voted: body.voted === true };
});

// --- Apps and plugins ----------------------------------------------------------------------
const has = (...names: string[]) => names.every((n) => Boolean(process.env[n]?.trim()));

/** Which outside services are connected. Says yes or no and never returns a key. */
export const getIntegrations = route(['ADMIN'], async () => {
  const [[wa], [waSent], [mail], [faces], [paid]] = await Promise.all([
    db.select({ n: count() }).from(whatsappContacts).where(eq(whatsappContacts.optedIn, true)),
    db.select({ at: max(whatsappMessages.createdAt) }).from(whatsappMessages).where(and(eq(whatsappMessages.direction, 'OUT'), ne(whatsappMessages.status, 'FAILED'))),
    db.select({ at: max(emailLogs.sentAt) }).from(emailLogs).where(eq(emailLogs.status, 'sent')),
    db.select({ n: count() }).from(faceProfiles),
    db.select({ at: max(feeInstallments.paidAt) }).from(feeInstallments).where(isNotNull(feeInstallments.razorpayPaymentId)),
  ]);
  const razorpay = has('RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET');
  return {
    integrations: [
      { key: 'WHATSAPP', connected: isWhatsAppConfigured(), partial: isWhatsAppConfigured() && !has('WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN'), count: Number(wa.n), lastUsedAt: waSent.at },
      { key: 'OPENAI', connected: has('OPENAI_API_KEY') },
      { key: 'RAZORPAY', connected: razorpay, testMode: razorpay && isTestModeConfigured(), lastUsedAt: paid.at },
      { key: 'LIVEKIT', connected: has('LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET') },
      { key: 'EMAIL', connected: isGmailConfigured(), lastUsedAt: mail.at },
      { key: 'FACE', connected: has('FACE_DATA_KEY'), count: Number(faces.n) },
    ],
  };
});

// --- Getting started -------------------------------------------------------------------------
const any = async (q: PromiseLike<unknown[]>) => (await q).length > 0;

/** First steps for each kind of user, ticked from what is really in the system. */
export const getGettingStarted = route([...EVERYONE], async ({ user, query }) => {
  const as = oneOf(query.as, EVERYONE, 'Portal');
  if (!user.roles.includes(as)) throw new HttpError(403, 'You do not have access to this.');
  const id = user.id;
  const checks: Record<string, Promise<boolean>> = as === 'ADMIN' ? {
    session: any(db.select({ x: academicSessions.id }).from(academicSessions).where(eq(academicSessions.isCurrent, true)).limit(1)),
    class: any(db.select({ x: cohorts.id }).from(cohorts).limit(1)),
    teacher: any(db.select({ x: teachers.id }).from(teachers).limit(1)),
    batch: any(db.select({ x: batches.id }).from(batches).limit(1)),
    student: any(db.select({ x: batchStudents.studentId }).from(batchStudents).limit(1)),
    timetable: any(db.select({ x: classes.id }).from(classes).limit(1)),
    fees: any(db.select({ x: feePlans.id }).from(feePlans).limit(1)),
    notice: any(db.select({ x: notices.id }).from(notices).limit(1)),
  } : as === 'TEACHER' ? {
    profile: any(db.select({ x: teachers.id }).from(teachers).where(and(eq(teachers.id, id), isNotNull(teachers.qualification), isNotNull(teachers.bio))).limit(1)),
    payout: any(db.select({ x: teacherPayoutDetails.teacherId }).from(teacherPayoutDetails).where(eq(teacherPayoutDetails.teacherId, id)).limit(1)),
    syllabus: any(db.select({ x: topics.id }).from(topics).innerJoin(batches, eq(batches.id, topics.batchId)).where(eq(batches.teacherId, id)).limit(1)),
    plan: any(db.select({ x: teachingPlans.id }).from(teachingPlans).where(eq(teachingPlans.teacherId, id)).limit(1)),
    test: any(db.select({ x: exams.id }).from(exams).innerJoin(batches, eq(batches.id, exams.batchId)).where(eq(batches.teacherId, id)).limit(1)),
    class: any(db.select({ x: classes.id }).from(classes).where(and(eq(classes.teacherId, id), eq(classes.status, 'COMPLETED'))).limit(1)),
  } : {
    batch: any(db.select({ x: batchStudents.batchId }).from(batchStudents).where(eq(batchStudents.studentId, id)).limit(1)),
    details: any(db.select({ x: studentProfiles.studentId }).from(studentProfiles).where(and(eq(studentProfiles.studentId, id), isNotNull(studentProfiles.dateOfBirth), isNotNull(studentProfiles.address))).limit(1)),
    test: any(db.select({ x: submissions.id }).from(submissions).where(eq(submissions.studentId, id)).limit(1)),
    doubt: any(db.select({ x: doubts.id }).from(doubts).where(eq(doubts.studentId, id)).limit(1)),
    idea: any(db.select({ x: ideas.id }).from(ideas).where(eq(ideas.authorId, id)).limit(1)),
  };
  const keys = Object.keys(checks);
  const done = await Promise.all(Object.values(checks));
  return { steps: keys.map((key, i) => ({ key, done: done[i] })) };
});
