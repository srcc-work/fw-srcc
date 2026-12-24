import { db } from '../../shared/db';
import { feeCredits, platformSettings, referrals, teachers, users } from '../../shared/schema';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { createNotification } from '../../shared/notificationHelper';
import { applyCredits } from './feeCredits';
import { HttpError, requiredText, route, rupees } from './http';
import { phone } from './admission';

export const referralCodeFor = (userId: string) => userId.replace(/-/g, '').slice(0, 8).toUpperCase();

export function normalizeReferralCode(raw: unknown): string | null {
  const code = String(raw ?? '').trim().toUpperCase();
  if (!code) return null;
  if (!/^[0-9A-F]{8}$/.test(code)) throw new HttpError(400, 'Referral codes have 8 characters. Check the code, or leave it blank.');
  return code;
}

async function loadSettings() {
  const [s] = await db.select({
    studentReward: platformSettings.referralStudentReward, teacherBonus: platformSettings.referralTeacherBonus, requiresPayment: platformSettings.referralRequiresPayment,
  }).from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
  return s ?? { studentReward: 0, teacherBonus: 0, requiresPayment: true };
}

/** Connects a newly created student to whoever referred them. A typed code wins;
 * otherwise the oldest open referral for the same email. Never blocks admission. */
export async function linkReferralOnEnrolment({ userId, fullName, email, code }: { userId: string; fullName: string; email: string; code: string | null }) {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const settings = await loadSettings();
    let [ref] = await db.select().from(referrals)
      .where(and(eq(referrals.referredEmail, cleanEmail), eq(referrals.status, 'PENDING'), isNull(referrals.referredUserId),
        code ? sql`upper(left(replace(${referrals.referrerId}::text, '-', ''), 8)) = ${code}` : undefined))
      .orderBy(asc(referrals.createdAt)).limit(1);
    if (!ref && code) {
      const [referrer] = await db.select({ id: users.id, teacherId: teachers.id }).from(users).leftJoin(teachers, eq(teachers.id, users.id))
        .where(and(isNull(users.deletedAt), sql`upper(left(replace(${users.id}::text, '-', ''), 8)) = ${code}`)).limit(1);
      if (!referrer || referrer.id === userId) return;
      [ref] = await db.insert(referrals).values({ referrerId: referrer.id, referredName: fullName, referredEmail: cleanEmail, referrerRole: referrer.teacherId ? 'TEACHER' : 'STUDENT' }).returning();
    }
    if (!ref) return;
    const rewardAmount = ref.referrerRole === 'TEACHER' ? settings.teacherBonus : settings.studentReward;
    await db.update(referrals).set({
      status: 'ENROLLED', enrolledAt: new Date(), referredUserId: userId, rewardAmount, rewardStatus: rewardAmount > 0 ? 'PENDING' : 'NONE',
    }).where(eq(referrals.id, ref.id));
    if (rewardAmount > 0 && !settings.requiresPayment) await earnReward(ref.id);
    await createNotification({ userId: ref.referrerId, category: 'SYSTEM', type: 'REFERRAL_UPDATED', title: 'Your referral enrolled!', message: `${fullName} has joined.`, metadata: { referralId: ref.id } });
  } catch (err) {
    console.error(`[Referral] Could not link referral for ${userId}:`, err);
  }
}

/** PENDING -> EARNED. Students get a fee deduction at once; a teacher's bonus is
 * picked up by the next payroll run (see payrollControllers.syncAutoLines). */
async function earnReward(referralId: string): Promise<boolean> {
  const ref = await db.transaction(async (tx) => {
    // The status condition makes this safe to call twice (two installments paid together).
    const [r] = await tx.update(referrals).set({ rewardStatus: 'EARNED' }).where(and(eq(referrals.id, referralId), eq(referrals.rewardStatus, 'PENDING'))).returning();
    if (!r) return null;
    if (r.referrerRole === 'STUDENT') {
      await tx.insert(feeCredits).values({ studentId: r.referrerId, amount: r.rewardAmount, remaining: r.rewardAmount, source: 'REFERRAL', reason: `Referral reward for ${r.referredName}`, referralId: r.id });
      await applyCredits(tx, r.referrerId);
      await tx.update(referrals).set({ rewardStatus: 'APPLIED', rewardAppliedAt: new Date() }).where(eq(referrals.id, r.id));
    }
    return r;
  });
  if (!ref) return false;
  await createNotification({
    userId: ref.referrerId, category: 'SYSTEM', type: 'REFERRAL_REWARD', title: 'Referral reward earned',
    message: ref.referrerRole === 'STUDENT' ? `₹${ref.rewardAmount} has been deducted from your fees for referring ${ref.referredName}.` : `₹${ref.rewardAmount} will be added to your next salary for referring ${ref.referredName}.`,
    metadata: { referralId: ref.id }, email: true,
  });
  return true;
}

export async function earnReferralOnPayment(studentId: string) {
  const [ref] = await db.select({ id: referrals.id }).from(referrals).where(and(eq(referrals.referredUserId, studentId), eq(referrals.rewardStatus, 'PENDING'))).limit(1);
  if (ref) await earnReward(ref.id);
}

// ── Referrer (student or teacher) ───────────────────────────────────────────

export const getMyReferrals = route(['STUDENT', 'TEACHER'], async ({ user }) => {
  const [rows, settings] = await Promise.all([
    db.select().from(referrals).where(eq(referrals.referrerId, user.id)).orderBy(desc(referrals.createdAt)), loadSettings(),
  ]);
  const paidOut = rows.filter((r) => r.rewardStatus === 'EARNED' || r.rewardStatus === 'APPLIED');
  return {
    referralCode: referralCodeFor(user.id), referrals: rows,
    rewardAmount: user.roles.includes('TEACHER') ? settings.teacherBonus : settings.studentReward,
    requiresPayment: settings.requiresPayment,
    stats: {
      total: rows.length, pending: rows.filter((r) => r.status === 'PENDING').length, enrolled: rows.filter((r) => r.status === 'ENROLLED').length,
      earned: paidOut.reduce((s, r) => s + r.rewardAmount, 0),
    },
  };
});

export const createMyReferral = route(['STUDENT', 'TEACHER'], async ({ user, body }) => {
  const referredName = requiredText(body.referredName, 'Name', 100);
  const referredEmail = requiredText(body.referredEmail, 'Email', 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(referredEmail)) throw new HttpError(400, 'Enter a valid email address.');
  const referredPhone = phone(body.referredPhone, 'Phone');
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, referredEmail)).limit(1);
  if (existing) throw new HttpError(409, 'This person already has an account.');
  const [dup] = await db.select({ id: referrals.id }).from(referrals).where(and(eq(referrals.referredEmail, referredEmail), eq(referrals.referrerId, user.id))).limit(1);
  if (dup) throw new HttpError(409, 'You have already referred this person.');
  const [referral] = await db.insert(referrals).values({
    referrerId: user.id, referredName, referredEmail, referredPhone, referrerRole: user.roles.includes('TEACHER') ? 'TEACHER' : 'STUDENT',
  }).returning();
  return { referral };
});

// ── Admin ───────────────────────────────────────────────────────────────────

export const getReferralSettings = route(['ADMIN'], async () => ({ settings: await loadSettings() }));

export const updateReferralSettings = route(['ADMIN'], async ({ user, body }) => {
  const values = {
    referralStudentReward: rupees(body.studentReward, 'Student reward', { max: 100_000 }),
    referralTeacherBonus: rupees(body.teacherBonus, 'Teacher bonus', { max: 100_000 }),
    referralRequiresPayment: body.requiresPayment !== false, updatedAt: new Date(), updatedBy: user.id,
  };
  await db.insert(platformSettings).values({ id: 'default', ...values }).onConflictDoUpdate({ target: platformSettings.id, set: values });
  return { settings: await loadSettings() };
});

/** Admin can release a reward early, e.g. when the first fee was settled offline. */
export const releaseReferralReward = route(['ADMIN'], async ({ params }) => {
  if (!(await earnReward(params.referralId))) throw new HttpError(409, 'This referral has no pending reward.');
  return {};
});
