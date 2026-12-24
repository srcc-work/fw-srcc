import { db } from '../../shared/db';
import { referrals, users } from '../../shared/schema';
import { eq, desc, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { createNotification } from '../../shared/notificationHelper';

// Student/teacher side and rewards live in referralRewards.ts.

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
    referrerRole: referrals.referrerRole,
    rewardAmount: referrals.rewardAmount,
    rewardStatus: referrals.rewardStatus,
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
