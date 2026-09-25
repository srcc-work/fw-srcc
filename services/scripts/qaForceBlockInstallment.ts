import { db } from '../shared/db';
import { feeInstallments } from '../shared/schema';
import { eq } from 'drizzle-orm';
import { getFeeBlockStatus } from '../shared/feeAccessGuard';

const installmentId = process.argv[2];
const batchId = process.argv[3];
const otherBatchId = process.argv[4];
const studentId = process.argv[5];

await db.update(feeInstallments).set({ status: 'BLOCKED' }).where(eq(feeInstallments.id, installmentId));
console.log('Forced installment to BLOCKED:', installmentId);

const blocked = await getFeeBlockStatus(batchId, studentId);
console.log('Target batch guard result:', blocked);

const other = await getFeeBlockStatus(otherBatchId, studentId);
console.log('Other batch guard result:', other);

process.exit(0);
