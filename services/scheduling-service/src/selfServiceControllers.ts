import { and, eq } from 'drizzle-orm';
import { db } from '../../shared/db';
import { batchChangeRequests, bookRequests, certificateRules, certificates, doubts, homeworkAssignments, referrals } from '../../shared/schema';
import { HttpError, requiredText, route, text } from './http';

// Changing or withdrawing something you sent, until someone has acted on it. The
// status is part of the WHERE clause, so a change that races with a review loses.

const gone = (what: string) => new HttpError(409, `This ${what} has already been handled, so it can no longer be changed.`);

export const editMyDoubt = route(['STUDENT'], async ({ user, params, body }) => {
  const [doubt] = await db.update(doubts)
    .set({ question: requiredText(body.question, 'Question', 500), description: text(body.description, 'Description', { max: 4000 }), updatedAt: new Date() })
    .where(and(eq(doubts.id, params.doubtId), eq(doubts.studentId, user.id), eq(doubts.status, 'NEW'))).returning();
  if (!doubt) throw gone('doubt');
  return { doubt };
});

export const withdrawMyDoubt = route(['STUDENT'], async ({ user, params }) => {
  const [row] = await db.delete(doubts).where(and(eq(doubts.id, params.doubtId), eq(doubts.studentId, user.id), eq(doubts.status, 'NEW'))).returning({ id: doubts.id });
  if (!row) throw gone('doubt');
  return {};
});

export const withdrawMyReferral = route(['STUDENT', 'TEACHER'], async ({ user, params }) => {
  const [row] = await db.delete(referrals)
    .where(and(eq(referrals.id, params.referralId), eq(referrals.referrerId, user.id), eq(referrals.status, 'PENDING'), eq(referrals.rewardStatus, 'NONE'))).returning({ id: referrals.id });
  if (!row) throw gone('referral');
  return {};
});

export const withdrawMyBookRequest = route(['STUDENT'], async ({ user, params }) => {
  const [row] = await db.delete(bookRequests).where(and(eq(bookRequests.id, params.requestId), eq(bookRequests.studentId, user.id), eq(bookRequests.status, 'PENDING'))).returning({ id: bookRequests.id });
  if (!row) throw gone('request');
  return {};
});

export const withdrawMyBatchChange = route(['STUDENT'], async ({ user, params }) => {
  const [row] = await db.delete(batchChangeRequests)
    .where(and(eq(batchChangeRequests.id, params.requestId), eq(batchChangeRequests.studentId, user.id), eq(batchChangeRequests.status, 'PENDING'))).returning({ id: batchChangeRequests.id });
  if (!row) throw gone('request');
  return {};
});

export const updateHomework = route(['TEACHER'], async ({ user, params, body }) => {
  const dueAt = new Date(body.dueAt);
  if (Number.isNaN(dueAt.getTime())) throw new HttpError(400, 'Enter a valid due date.');
  const [homework] = await db.update(homeworkAssignments)
    .set({ title: requiredText(body.title, 'Title'), description: text(body.description, 'Instructions', { max: 4000 }), dueAt })
    .where(and(eq(homeworkAssignments.id, params.homeworkId), eq(homeworkAssignments.teacherId, user.id))).returning();
  if (!homework) throw new HttpError(404, 'Assignment not found.');
  return { homework };
});

export const updateCertificateRule = route(['ADMIN'], async ({ params, body }) => {
  const [rule] = await db.select().from(certificateRules).where(eq(certificateRules.id, params.ruleId)).limit(1);
  if (!rule) throw new HttpError(404, 'Rule not found.');
  let thresholdPercent = rule.thresholdPercent;
  if (rule.trigger !== 'BATCH_COMPLETION' && body.thresholdPercent !== undefined) {
    thresholdPercent = Number(body.thresholdPercent);
    if (!Number.isInteger(thresholdPercent) || thresholdPercent < 1 || thresholdPercent > 100) throw new HttpError(400, 'Percentage must be a whole number from 1 to 100.');
  }
  const [updated] = await db.update(certificateRules).set({
    title: body.title === undefined ? rule.title : requiredText(body.title, 'Title'), thresholdPercent,
    isActive: typeof body.isActive === 'boolean' ? body.isActive : rule.isActive,
  }).where(eq(certificateRules.id, rule.id)).returning();
  return { rule: updated };
});

/** The public check page stops confirming a certificate as soon as it is revoked. */
export const revokeCertificate = route(['ADMIN'], async ({ params }) => {
  const [row] = await db.delete(certificates).where(eq(certificates.id, params.certificateId)).returning({ id: certificates.id });
  if (!row) throw new HttpError(404, 'Certificate not found.');
  return {};
});
