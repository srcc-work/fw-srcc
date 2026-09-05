import cron from 'node-cron';
import { db } from '../../../shared/db';
import { batches, platformSettings, teacherPayments, classes } from '../../../shared/schema';
import { and, eq, gte, sql } from 'drizzle-orm';
import { createNotification } from '../../../shared/notificationHelper';
import { redis } from '../../../shared/redis';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ELIGIBILITY_WINDOW_DAYS = 30;

// Daily nudge for a teacher who has an eligible-but-unrequested payment
// sitting on a batch — same eligibility math as
// teacherPaymentControllers.ts's getTeacherPaymentEligibility (duplicated
// rather than shared, matching this codebase's existing per-cron-job
// convention of not importing controller logic into cron jobs). A batch
// pays out once, ever (no recurring monthly cycle — admin creates a fresh
// batch next month instead), and the window closes the moment the batch has
// no classes left to run, so a batch that already ended without being
// requested is silently skipped here too, not just server-side on request.
// Dedup'd by day via Redis, same pattern as the other daily jobs in
// notificationJobs.ts.
export function startTeacherPaymentReminderJob() {
  console.log('[Scheduling Service] Starting teacher payment reminder job...');

  cron.schedule('0 10 * * *', async () => {
    try {
      const settingsRows = await db.select({ rate: platformSettings.teacherPaymentDefaultRate }).from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
      const defaultRate = settingsRows[0]?.rate ?? 3000;

      const eligibleBatches = await db.select().from(batches).where(sql`${batches.bundleId} IS NOT NULL`);

      for (const batch of eligibleBatches) {
        const periodStart = batch.startDate || batch.createdAt;
        const daysElapsed = (Date.now() - periodStart.getTime()) / MS_PER_DAY;
        if (daysElapsed < ELIGIBILITY_WINDOW_DAYS) continue;

        const [{ count: futureClasses }] = await db.select({ count: sql<number>`count(*)::int` }).from(classes)
          .where(and(eq(classes.batchId, batch.id), gte(classes.scheduledFor, new Date())));
        if (futureClasses === 0) continue; // batch already finished — window closed

        const existingRows = await db.select({ status: teacherPayments.status }).from(teacherPayments)
          .where(eq(teacherPayments.batchId, batch.id));
        if (existingRows.some((p) => p.status === 'requested' || p.status === 'approved' || p.status === 'paid')) continue;

        const dedupKey = `notified:teacher-payment-due:${batch.id}:${new Date().toISOString().slice(0, 10)}`;
        if (await redis.get(dedupKey)) continue;

        const amount = batch.teacherPaymentRate ?? defaultRate;
        await createNotification({
          userId: batch.teacherId,
          category: 'SYSTEM',
          type: 'TEACHER_PAYMENT_AVAILABLE',
          title: 'Payment available to withdraw',
          message: `₹${amount} is available to withdraw for "${batch.name}". Request it from the Payments tab.`,
          metadata: { batchId: batch.id },
          email: true,
        });

        await redis.set(dedupKey, 'true', 'EX', 86400);
      }
    } catch (e) {
      console.error('[Cron] Error in Teacher Payment Reminder job:', e);
    }
  });
}
