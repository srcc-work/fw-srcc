import { db } from './db';
import { feePlans, feeInstallments } from './schema';
import { eq, and } from 'drizzle-orm';

export interface FeeBlockStatus {
  blocked: boolean;
  reason?: string;
}

// Single source of truth for "is this student locked out of this specific
// batch's classes/recordings/chat over unpaid fees" - called independently
// from scheduling-service, recording-service and chat-webhook-service (three
// separate Bun processes that can't import from each other directly, but can
// all import this shared module). Deliberately scoped to one (batchId,
// studentId) pair - a block on one batch never affects a student's other
// batches.
export async function getFeeBlockStatus(batchId: string, studentId: string): Promise<FeeBlockStatus> {
  const planRows = await db.select().from(feePlans)
    .where(and(eq(feePlans.batchId, batchId), eq(feePlans.studentId, studentId), eq(feePlans.status, 'ACTIVE')))
    .limit(1);
  const plan = planRows[0];
  if (!plan) return { blocked: false }; // no active fee plan for this batch - nothing to enforce

  // Admin's grace override always wins while it's still in the future,
  // regardless of installment status - the cron never re-blocks during this
  // window either (see feeInstallmentJob.ts), so this check alone is enough.
  if (plan.overrideUntil && new Date(plan.overrideUntil).getTime() > Date.now()) {
    return { blocked: false };
  }

  const blockedInstallment = await db.select({ installmentNumber: feeInstallments.installmentNumber })
    .from(feeInstallments)
    .where(and(eq(feeInstallments.feePlanId, plan.id), eq(feeInstallments.status, 'BLOCKED')))
    .limit(1);

  if (blockedInstallment.length > 0) {
    return { blocked: true, reason: `Installment ${blockedInstallment[0].installmentNumber} is overdue - please pay from your Fees tab to restore access.` };
  }
  return { blocked: false };
}
