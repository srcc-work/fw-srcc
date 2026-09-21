import { db } from '../../shared/db';
import { batchStudents } from '../../shared/schema';
import { eq, and } from 'drizzle-orm';

// Shared across doubtControllers/feedbackControllers/courseControllers/etc -
// the one canonical "is this student on this batch's roster" check.
export async function isStudentInBatch(batchId: string, studentId: string): Promise<boolean> {
  const rows = await db.select().from(batchStudents)
    .where(and(eq(batchStudents.batchId, batchId), eq(batchStudents.studentId, studentId))).limit(1);
  return rows.length > 0;
}
