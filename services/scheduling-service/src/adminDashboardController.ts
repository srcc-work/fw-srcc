import { db } from '../../shared/db';
import { users, students, teachers, batches, classes, payments } from '../../shared/schema';
import { gte, desc, eq } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { filterRealPayments } from './paymentControllers';

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function dateKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

function monthKey(d: Date) {
  return d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
}

/**
 * Single aggregation endpoint for the admin dashboard - computed on read
 * from existing tables (no separate stats/snapshot table), same approach
 * as getClassAttendance. Kept as one round trip rather than N small
 * endpoints since every number here is cheap (counts/sums over indexed
 * columns) and the dashboard renders them all together.
 */
export async function getAdminDashboardStats({ headers, set }: any) {
  try {
    const admin = await verifyToken(headers['authorization']);
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const now = new Date();
    const fourteenDaysAgo = startOfDay(new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000));
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [
      studentRows,
      teacherRows,
      batchRows,
      recentClasses,
      recentPayments,
    ] = await Promise.all([
      db.select({ id: students.id }).from(students),
      db.select({ id: teachers.id }).from(teachers),
      db.select({ id: batches.id, subject: batches.subject, isDeleted: batches.isDeleted }).from(batches),
      db.select({ id: classes.id, scheduledFor: classes.scheduledFor, status: classes.status })
        .from(classes)
        .where(gte(classes.scheduledFor, fourteenDaysAgo)),
      db.select({ id: payments.id, amount: payments.amount, status: payments.status, createdAt: payments.createdAt, razorpayPaymentId: payments.razorpayPaymentId })
        .from(payments)
        .where(gte(payments.createdAt, sixMonthsAgo)),
    ]);

    const activeBatches = batchRows.filter((b) => !b.isDeleted).length;

    const upcomingClasses = recentClasses.filter(
      (c) => c.scheduledFor >= now && c.scheduledFor <= weekFromNow && (c.status as string) !== 'CANCELLED',
    ).length;
    const completedRecently = recentClasses.filter((c) => c.status === 'COMPLETED').length;

    // Only Razorpay-verified rows count toward revenue - see
    // paymentControllers.ts's isRealPayment for why the local `status`
    // column alone isn't trustworthy here.
    const realRecentPayments = await filterRealPayments(recentPayments);
    const totalRevenue = realRecentPayments
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + p.amount, 0);
    const pendingRevenue = realRecentPayments
      .filter((p) => p.status === 'pending')
      .reduce((sum, p) => sum + p.amount, 0);

    // Trend: classes scheduled per day, last 14 days (for TrendChart).
    const trendMap = new Map<string, number>();
    for (let i = 0; i < 14; i++) {
      const d = new Date(fourteenDaysAgo.getTime() + i * 24 * 60 * 60 * 1000);
      trendMap.set(dateKey(d), 0);
    }
    for (const c of recentClasses) {
      const key = dateKey(c.scheduledFor);
      if (trendMap.has(key)) trendMap.set(key, (trendMap.get(key) || 0) + 1);
    }
    const classesTrend = Array.from(trendMap.entries()).map(([date, count]) => ({
      date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      Classes: count,
    }));

    // Distribution: active batches by subject (for DistributionChart).
    const subjectCounts = new Map<string, number>();
    for (const b of batchRows) {
      if (b.isDeleted) continue;
      subjectCounts.set(b.subject, (subjectCounts.get(b.subject) || 0) + 1);
    }
    const batchesBySubject = Array.from(subjectCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, value]) => ({ name, value }));

    // Compare: revenue collected per month, last 6 months (for CompareChart).
    const revenueByMonth = new Map<string, number>();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      revenueByMonth.set(monthKey(d), 0);
    }
    for (const p of realRecentPayments) {
      if (p.status !== 'paid') continue;
      const key = monthKey(p.createdAt);
      if (revenueByMonth.has(key)) revenueByMonth.set(key, (revenueByMonth.get(key) || 0) + p.amount);
    }
    const revenueTrend = Array.from(revenueByMonth.entries()).map(([month, Revenue]) => ({ month, Revenue }));

    // Recent fee collections table - real joined rows, most recent first,
    // capped at 8 since this is a dashboard glance, not a full ledger page.
    const recentPaymentRows = await db
      .select({ id: payments.id, studentId: payments.studentId, amount: payments.amount, status: payments.status, createdAt: payments.createdAt, studentName: users.fullName })
      .from(payments)
      .innerJoin(users, eq(payments.studentId, users.id))
      .orderBy(desc(payments.createdAt))
      .limit(8);
    const recentFeeCollections = recentPaymentRows.map((p) => ({
      id: p.id,
      studentName: p.studentName,
      amount: p.amount,
      status: p.status,
      date: p.createdAt,
    }));

    return {
      success: true,
      stats: {
        totalStudents: studentRows.length,
        totalTeachers: teacherRows.length,
        activeBatches,
        upcomingClasses,
        completedRecently,
        totalRevenue,
        pendingRevenue,
      },
      classesTrend,
      batchesBySubject,
      revenueTrend,
      recentFeeCollections,
    };
  } catch (err: any) {
    console.error('getAdminDashboardStats Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}
