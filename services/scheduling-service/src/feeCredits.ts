import { db } from '../../shared/db';
import { batches, feeCreditApplications, feeCredits, feeInstallments, feePlans, receipts, students, users } from '../../shared/schema';
import { and, asc, desc, eq, gt, ne } from 'drizzle-orm';
import { createNotification } from '../../shared/notificationHelper';
import { HttpError, oneOf, requiredText, route, rupees, text } from './http';
import { earnReferralOnPayment } from './referralRewards';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export const PAYMENT_MODES = ['CASH', 'UPI', 'CARD', 'CHEQUE', 'BANK_TRANSFER'] as const;

/** Sets a student's outstanding credit off against what they owe, oldest credit
 * first. Before a payment option is chosen the plan total drops; afterwards the
 * next unpaid installments drop. Anything left over waits for the next plan. */
export async function applyCredits(tx: Tx, studentId: string): Promise<void> {
  const credits = await tx.select().from(feeCredits)
    .where(and(eq(feeCredits.studentId, studentId), gt(feeCredits.remaining, 0))).orderBy(asc(feeCredits.createdAt)).for('update');
  if (credits.length === 0) return;
  const plans = await tx.select().from(feePlans)
    .where(and(eq(feePlans.studentId, studentId), eq(feePlans.status, 'ACTIVE'))).orderBy(asc(feePlans.createdAt)).for('update');

  for (const plan of plans) {
    let planTotal = plan.totalAmount;
    const dues: { installmentId: string | null; owed: number }[] = plan.planType === null
      ? [{ installmentId: null, owed: plan.totalAmount }]
      : (await tx.select().from(feeInstallments).where(and(eq(feeInstallments.feePlanId, plan.id), ne(feeInstallments.status, 'PAID')))
          .orderBy(asc(feeInstallments.installmentNumber)).for('update')).map((i) => ({ installmentId: i.id, owed: i.amount }));

    for (const due of dues) {
      const before = due.owed;
      for (const credit of credits) {
        const used = Math.min(credit.remaining, due.owed);
        if (used <= 0) continue;
        credit.remaining -= used;
        due.owed -= used;
        await tx.update(feeCredits).set({ remaining: credit.remaining }).where(eq(feeCredits.id, credit.id));
        await tx.insert(feeCreditApplications).values({ creditId: credit.id, feePlanId: plan.id, installmentId: due.installmentId, amount: used });
      }
      if (due.owed === before) continue;
      planTotal -= before - due.owed;
      if (due.installmentId) {
        await tx.update(feeInstallments).set({ amount: due.owed, ...(due.owed === 0 ? { status: 'PAID' as const, paidAt: new Date() } : {}) }).where(eq(feeInstallments.id, due.installmentId));
      }
    }
    if (planTotal === plan.totalAmount) continue;
    const settled = dues.every((d) => d.owed === 0);
    await tx.update(feePlans).set({ totalAmount: planTotal, ...(settled ? { status: 'COMPLETED' as const } : {}) }).where(eq(feePlans.id, plan.id));
  }
}

export const receiptNumber = (seq: number) => `RCPT-${String(seq).padStart(6, '0')}`;

async function issueFeeReceipt(studentId: string, installment: typeof feeInstallments.$inferSelect, payment: { mode: string; reference?: string | null; issuedBy?: string }) {
  const [info] = await db.select({ student: users.fullName, batch: batches.name, count: feePlans.installmentCount }).from(feePlans)
    .innerJoin(users, eq(users.id, feePlans.studentId)).innerJoin(batches, eq(batches.id, feePlans.batchId)).where(eq(feePlans.id, installment.feePlanId)).limit(1);
  await db.insert(receipts).values({
    kind: 'FEE', refId: installment.id, studentId, payerName: info?.student ?? 'Student',
    description: `${info?.batch ?? 'Course'} fee, installment ${installment.installmentNumber} of ${info?.count ?? 1}`,
    amount: installment.amount, paymentMode: payment.mode, reference: payment.reference ?? null, issuedBy: payment.issuedBy ?? null,
  }).onConflictDoNothing();
}

/** Runs after money has been recorded. The payment itself is already saved, so a
 * failure here is logged for follow-up, never reported as a failed payment. */
export async function afterFeePaid(studentId: string, paid: (typeof feeInstallments.$inferSelect)[], payment: { mode: string; reference?: string | null; issuedBy?: string }) {
  try {
    for (const i of paid) await issueFeeReceipt(studentId, i, payment);
    await earnReferralOnPayment(studentId);
  } catch (err) {
    console.error(`[Fees] Receipt/referral follow-up failed for student ${studentId}:`, err);
  }
}

// ── Admin ───────────────────────────────────────────────────────────────────

export const listFeeCreditsAdmin = route(['ADMIN'], async ({ query }) => {
  const rows = await db.select({ credit: feeCredits, studentName: users.fullName }).from(feeCredits)
    .innerJoin(users, eq(users.id, feeCredits.studentId))
    .where(query.studentId ? eq(feeCredits.studentId, query.studentId) : undefined).orderBy(desc(feeCredits.createdAt)).limit(500);
  return { credits: rows.map((r) => ({ ...r.credit, studentName: r.studentName })) };
});

export const createFeeDeductionAdmin = route(['ADMIN'], async ({ user, body }) => {
  const amount = rupees(body.amount, 'Amount', { min: 1 });
  const reason = requiredText(body.reason, 'Reason');
  const [s] = await db.select({ id: students.id }).from(students).where(eq(students.id, body.studentId)).limit(1);
  if (!s) throw new HttpError(404, 'Student not found.');
  const credit = await db.transaction(async (tx) => {
    const [row] = await tx.insert(feeCredits).values({ studentId: s.id, amount, remaining: amount, source: 'CONCESSION', reason, createdBy: user.id }).returning();
    await applyCredits(tx, s.id);
    return (await tx.select().from(feeCredits).where(eq(feeCredits.id, row.id)))[0];
  });
  await createNotification({ userId: s.id, category: 'SYSTEM', type: 'FEE_DEDUCTION', title: 'Fee deduction added', message: `₹${amount} has been deducted from your fees: ${reason}.` });
  return { credit };
});

/** Unused deductions can be withdrawn; once set off they are part of the ledger. */
export const deleteFeeDeductionAdmin = route(['ADMIN'], async ({ params }) => {
  const [row] = await db.select().from(feeCredits).where(eq(feeCredits.id, params.id)).limit(1);
  if (!row) throw new HttpError(404, 'Deduction not found.');
  if (row.remaining !== row.amount || row.source === 'REFERRAL') throw new HttpError(409, 'This deduction has already been used, or came from a referral, so it cannot be removed.');
  await db.delete(feeCredits).where(and(eq(feeCredits.id, row.id), eq(feeCredits.remaining, row.amount)));
  return {};
});

/** Front-desk collection: cash, UPI, cheque and so on against one installment. */
export const collectInstallmentAdmin = route(['ADMIN'], async ({ user, params, body }) => {
  const mode = oneOf(body.paymentMode, PAYMENT_MODES, 'Payment mode');
  const reference = text(body.reference, 'Reference', { max: 100, required: mode !== 'CASH' });
  const [row] = await db.select({ i: feeInstallments, studentId: feePlans.studentId, planStatus: feePlans.status }).from(feeInstallments)
    .innerJoin(feePlans, eq(feePlans.id, feeInstallments.feePlanId)).where(eq(feeInstallments.id, params.id)).limit(1);
  if (!row) throw new HttpError(404, 'Installment not found.');
  if (row.planStatus === 'CANCELLED') throw new HttpError(409, 'This fee plan was cancelled.');
  const [paid] = await db.update(feeInstallments).set({ status: 'PAID', paidAt: new Date() })
    .where(and(eq(feeInstallments.id, params.id), ne(feeInstallments.status, 'PAID'))).returning();
  if (!paid) throw new HttpError(409, 'This installment is already paid.');
  const open = await db.select({ id: feeInstallments.id }).from(feeInstallments).where(and(eq(feeInstallments.feePlanId, paid.feePlanId), ne(feeInstallments.status, 'PAID'))).limit(1);
  if (open.length === 0) await db.update(feePlans).set({ status: 'COMPLETED' }).where(eq(feePlans.id, paid.feePlanId));
  await afterFeePaid(row.studentId, [paid], { mode, reference, issuedBy: user.id });
  const [receipt] = await db.select().from(receipts).where(and(eq(receipts.kind, 'FEE'), eq(receipts.refId, paid.id))).limit(1);
  return { installment: paid, receipt: receipt ? { ...receipt, number: receiptNumber(receipt.seq) } : null };
});

export const listReceiptsAdmin = route(['ADMIN'], async () => {
  const rows = await db.select().from(receipts).orderBy(desc(receipts.seq)).limit(1000);
  return { receipts: rows.map((r) => ({ ...r, number: receiptNumber(r.seq) })) };
});

// ── Student ─────────────────────────────────────────────────────────────────

export const getMyFeeRecords = route(['STUDENT'], async ({ user }) => {
  const [credits, mine] = await Promise.all([
    db.select({ id: feeCredits.id, amount: feeCredits.amount, remaining: feeCredits.remaining, reason: feeCredits.reason, createdAt: feeCredits.createdAt })
      .from(feeCredits).where(eq(feeCredits.studentId, user.id)).orderBy(desc(feeCredits.createdAt)),
    db.select().from(receipts).where(eq(receipts.studentId, user.id)).orderBy(desc(receipts.seq)),
  ]);
  return { credits, receipts: mine.map((r) => ({ ...r, number: receiptNumber(r.seq) })) };
});
