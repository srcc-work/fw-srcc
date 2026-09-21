import { db } from '../../shared/db';
import { referrals, users } from '../../shared/schema';
import { eq, desc, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { createNotification } from '../../shared/notificationHelper';

// ── Student: own referral pipeline + shareable code ──────────────────────────
// No dedicated "code" table - the referral code is just the referrer's own
// user id, short-formed. Simpler than minting/storing a separate code row,
// and still unique/stable per student.

function referralCodeFor(userId: string): string {
  return userId.replace(/-/g, '').slice(0, 8).toUpperCase();
}

export const getStudentReferrals = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const rows = await db.select().from(referrals)
    .where(eq(referrals.referrerId, user.id))
    .orderBy(desc(referrals.createdAt));

  return {
    success: true,
    referralCode: referralCodeFor(user.id),
    referrals: rows,
    stats: {
      total: rows.length,
      pending: rows.filter((r) => r.status === 'PENDING').length,
      enrolled: rows.filter((r) => r.status === 'ENROLLED').length,
    },
  };
};

export const createReferral = async ({ headers, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('STUDENT')) {
    set.status = 403;
    return { success: false, error: 'Unauthorized.' };
  }
  const { referredName, referredEmail, referredPhone } = body;
  if (!referredName || !referredEmail) {
    set.status = 400;
    return { success: false, error: 'referredName and referredEmail are required.' };
  }
  const [row] = await db.insert(referrals).values({
    referrerId: user.id,
    referredName,
    referredEmail: referredEmail.trim().toLowerCase(),
    referredPhone: referredPhone || null,
  }).returning();
  return { success: true, referral: row };
};

// ── Admin: cross-student referral ledger ─────────────────────────────────────

export const getAdminReferrals = async ({ headers, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const rows = await db.select({
    id: referrals.id,
    referrerId: referrals.referrerId,
    referrerName: users.fullName,
    referredName: referrals.referredName,
    referredEmail: referrals.referredEmail,
    referredPhone: referrals.referredPhone,
    status: referrals.status,
    createdAt: referrals.createdAt,
    enrolledAt: referrals.enrolledAt,
  })
    .from(referrals)
    .innerJoin(users, eq(referrals.referrerId, users.id))
    .orderBy(desc(referrals.createdAt));

  const leaderboard = await db.select({
    referrerId: referrals.referrerId,
    referrerName: users.fullName,
    total: sql<number>`count(*)::int`,
    enrolled: sql<number>`count(*) filter (where ${referrals.status} = 'ENROLLED')::int`,
  })
    .from(referrals)
    .innerJoin(users, eq(referrals.referrerId, users.id))
    .groupBy(referrals.referrerId, users.fullName)
    .orderBy(desc(sql`count(*)`));

  return { success: true, referrals: rows, leaderboard };
};

export const updateReferralStatusAdmin = async ({ headers, params, body, set }: any) => {
  const user = await verifyToken(headers['authorization']);
  if (!user || !user.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Admin only.' };
  }
  const { status } = body;
  if (!['PENDING', 'ENROLLED', 'EXPIRED'].includes(status)) {
    set.status = 400;
    return { success: false, error: 'Invalid status.' };
  }
  const updates: Record<string, any> = { status };
  if (status === 'ENROLLED') updates.enrolledAt = new Date();

  const [updated] = await db.update(referrals).set(updates).where(eq(referrals.id, params.referralId)).returning();
  if (!updated) {
    set.status = 404;
    return { success: false, error: 'Referral not found.' };
  }

  try {
    await createNotification({
      userId: updated.referrerId,
      category: 'SYSTEM',
      type: 'REFERRAL_UPDATED',
      title: status === 'ENROLLED' ? 'Your referral enrolled!' : 'Referral status updated',
      message: `${updated.referredName} is now ${status.toLowerCase()}.`,
      metadata: { referralId: updated.id },
    });
  } catch (err) {
    console.error('Error sending referral-updated notification:', err);
  }

  return { success: true, referral: updated };
};
