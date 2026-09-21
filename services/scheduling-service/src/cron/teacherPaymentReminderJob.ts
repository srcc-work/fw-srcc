import cron from 'node-cron';
import { db } from '../../../shared/db';
import { batches, platformSettings } from '../../../shared/schema';
import { and, eq } from 'drizzle-orm';
import { createNotification } from '../../../shared/notificationHelper';
import { redis } from '../../../shared/redis';
import { resolveEffectiveTeacherIds, findLatestUnrequestedPeriod, type BatchForPayout } from '../teacherPayoutEligibility';

function formatPeriodLabel(period: string): string {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// Daily nudge for a teacher who has an eligible-but-unrequested payment
// period on a batch they teach - same per-(batch,teacher,period) math as
// teacherPaymentControllers.ts's getTeacherPaymentEligibility, via the
// shared teacherPayoutEligibility.ts module. A batch can have more than one
// teacher (one per subject-slot) - each is notified independently about
// their own outstanding period, not just the batch's primary teacherId.
export function startTeacherPaymentReminderJob() {
  console.log('[Scheduling Service] Starting teacher payment reminder job...');

  cron.schedule('0 10 * * *', async () => {
    try {
      const settingsRows = await db.select({ rate: platformSettings.teacherPaymentDefaultRate }).from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
      const defaultRate = settingsRows[0]?.rate ?? 3000;

      const allBatches = await db.select().from(batches)
        .where(and(eq(batches.isDeleted, false), eq(batches.isEvaluation, false)));

      for (const batch of allBatches) {
        const teacherIds = resolveEffectiveTeacherIds(batch as BatchForPayout);
        for (const teacherId of teacherIds) {
          const latest = await findLatestUnrequestedPeriod(batch as BatchForPayout, teacherId);
          if (!latest) continue;

          const dedupKey = `notified:teacher-payment-due:${batch.id}:${teacherId}:${latest.period}:${new Date().toISOString().slice(0, 10)}`;
          if (await redis.get(dedupKey)) continue;

          const amount = batch.teacherPaymentRate ?? defaultRate;
          await createNotification({
            userId: teacherId,
            category: 'SYSTEM',
            type: 'TEACHER_PAYMENT_AVAILABLE',
            title: 'Payment available to withdraw',
            message: `₹${amount} is available to withdraw for "${batch.name}" (${formatPeriodLabel(latest.period)}). Request it from the Payments tab.`,
            metadata: { batchId: batch.id, period: latest.period },
            email: true,
          });

          await redis.set(dedupKey, 'true', 'EX', 86400);
        }
      }
    } catch (e) {
      console.error('[Cron] Error in Teacher Payment Reminder job:', e);
    }
  });
}
