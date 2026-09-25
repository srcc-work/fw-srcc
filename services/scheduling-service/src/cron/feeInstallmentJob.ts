import cron from 'node-cron';
import { db } from '../../../shared/db';
import { feePlans, feeInstallments, batches } from '../../../shared/schema';
import { eq, and, lte, gt, ne } from 'drizzle-orm';
import { createNotification } from '../../../shared/notificationHelper';
import { redis } from '../../../shared/redis';
import {
  installmentDueReminder, installmentOverdueBlocked,
} from '../../../shared/email/templates/paymentNotifications';

const GRACE_PERIOD_DAYS = 3;

async function dedup(key: string, ttlSeconds = 86400): Promise<boolean> {
  if (await redis.get(key)) return true;
  await redis.set(key, 'true', 'EX', ttlSeconds);
  return false;
}

// Daily: 3 passes over ACTIVE plans' unpaid installments.
// 1. Due-date reminder (day-of, once).
// 2. Past due, still within GRACE_PERIOD_DAYS: mark OVERDUE, remind.
// 3. Past due + grace period elapsed, no live admin override: mark BLOCKED -
//    this is what feeAccessGuard.ts (shared) actually enforces on. Never
//    re-blocks (or un-blocks) a plan while its overrideUntil is still in the
//    future, regardless of installment payment state - admin's call stands
//    until it expires.
export function startFeeInstallmentJob() {
  console.log('[Scheduling Service] Starting fee installment job...');

  cron.schedule('0 9 * * *', async () => {
    const today = new Date().toISOString().slice(0, 10);
    try {
      const rows = await db.select({
        installment: feeInstallments,
        plan: feePlans,
        batchName: batches.name,
      })
        .from(feeInstallments)
        .innerJoin(feePlans, eq(feeInstallments.feePlanId, feePlans.id))
        .innerJoin(batches, eq(feePlans.batchId, batches.id))
        .where(and(
          eq(feePlans.status, 'ACTIVE'),
          ne(feeInstallments.status, 'PAID'),
        ));

      const now = Date.now();

      for (const { installment, plan, batchName } of rows) {
        const dueTime = new Date(installment.dueDate).getTime();
        const graceEndTime = dueTime + GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000;
        const overrideActive = !!plan.overrideUntil && new Date(plan.overrideUntil).getTime() > now;

        if (now < dueTime) continue; // not due yet - nothing to do

        if (now >= graceEndTime) {
          // Past grace period - block, unless admin's override is still live.
          if (!overrideActive && installment.status !== 'BLOCKED') {
            await db.update(feeInstallments).set({ status: 'BLOCKED' }).where(eq(feeInstallments.id, installment.id));
            const dedupKey = `fee:blocked-notified:${installment.id}`;
            if (!(await dedup(dedupKey))) {
              await createNotification({
                userId: plan.studentId,
                category: 'SYSTEM',
                type: 'FEE_INSTALLMENT_BLOCKED',
                title: 'Access paused - fees overdue',
                message: installmentOverdueBlocked(installment.amount, batchName, installment.installmentNumber),
                metadata: { feePlanId: plan.id, installmentId: installment.id, batchId: plan.batchId },
                email: true,
              });
            }
          }
          continue;
        }

        // Within grace period, past due: OVERDUE + one reminder per day.
        if (installment.status !== 'OVERDUE') {
          await db.update(feeInstallments).set({ status: 'OVERDUE' }).where(eq(feeInstallments.id, installment.id));
        }
        const reminderKey = `fee:overdue-reminded:${installment.id}:${today}`;
        if (!(await dedup(reminderKey))) {
          await createNotification({
            userId: plan.studentId,
            category: 'SYSTEM',
            type: 'FEE_INSTALLMENT_OVERDUE',
            title: 'Installment overdue',
            message: installmentDueReminder(installment.amount, batchName, installment.installmentNumber, new Date(installment.dueDate)),
            metadata: { feePlanId: plan.id, installmentId: installment.id, batchId: plan.batchId },
            email: true,
          });
        }
      }

      // Due-today reminder for installments not yet overdue.
      const dueTodayRows = await db.select({
        installment: feeInstallments, plan: feePlans, batchName: batches.name,
      })
        .from(feeInstallments)
        .innerJoin(feePlans, eq(feeInstallments.feePlanId, feePlans.id))
        .innerJoin(batches, eq(feePlans.batchId, batches.id))
        .where(and(
          eq(feePlans.status, 'ACTIVE'),
          eq(feeInstallments.status, 'DUE'),
          lte(feeInstallments.dueDate, new Date(new Date().setHours(23, 59, 59, 999))),
          gt(feeInstallments.dueDate, new Date(new Date().setHours(0, 0, 0, 0))),
        ));
      for (const { installment, plan, batchName } of dueTodayRows) {
        const dedupKey = `fee:due-reminded:${installment.id}:${today}`;
        if (await dedup(dedupKey)) continue;
        await createNotification({
          userId: plan.studentId,
          category: 'SYSTEM',
          type: 'FEE_INSTALLMENT_DUE',
          title: 'Installment due today',
          message: installmentDueReminder(installment.amount, batchName, installment.installmentNumber, new Date(installment.dueDate)),
          metadata: { feePlanId: plan.id, installmentId: installment.id, batchId: plan.batchId },
          email: true,
        });
      }
    } catch (e) {
      console.error('[Cron] Error in Fee Installment job:', e);
    }
  });
}
