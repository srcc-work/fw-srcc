import cron from 'node-cron';
import { db } from '../../../shared/db';
import {
  certificateRules,
  certificates,
  batches,
  batchStudents,
  attendanceRecords,
  classes,
  exams,
  submissions,
} from '../../../shared/schema';
import { and, eq, isNotNull, lte, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { createNotification } from '../../../shared/notificationHelper';
import { redis } from '../../../shared/redis';

// Auto-issue evaluator for certificateRules - locked scope (2026-09-25):
// auto-trigger requires BOTH batch completion AND (for threshold rules) the
// attendance/score threshold, not either condition alone. A BATCH_COMPLETION
// rule needs only the completion half; ATTENDANCE_THRESHOLD/SCORE_THRESHOLD
// rules need completion + the student clearing the threshold. "Completion"
// means batches.endDate is set and has passed - an indefinite (endDate null)
// batch never auto-completes, matching the endDate column's own documented
// "null means runs indefinitely" contract.
//
// No templateId on certificateRules (unlike issueCertificateAdmin's manual
// path) - auto-issued certificates land as a plain DB record with no
// rendered PNG (filePath null), same as a manual issue with no template
// selected. Judgment call: extending the rule shape to pick a template is a
// reasonable follow-up, not required to satisfy the locked auto-trigger
// criteria itself.
export function startCertificateAutoIssueJob() {
  console.log('[Scheduling Service] Starting certificate auto-issue job...');

  cron.schedule('0 11 * * *', async () => {
    try {
      const now = new Date();
      const rules = await db.select().from(certificateRules).where(eq(certificateRules.isActive, true));

      for (const rule of rules) {
        const [batch] = await db.select().from(batches).where(eq(batches.id, rule.batchId)).limit(1);
        if (!batch || !batch.endDate || batch.endDate > now) continue; // not completed yet

        const roster = await db.select().from(batchStudents).where(eq(batchStudents.batchId, rule.batchId));
        if (roster.length === 0) continue;

        for (const { studentId } of roster) {
          const dedupKey = `cert-rule-issued:${rule.id}:${studentId}`;
          if (await redis.get(dedupKey)) continue;

          const existing = await db.select({ id: certificates.id }).from(certificates)
            .where(and(
              eq(certificates.studentId, studentId),
              eq(certificates.batchId, rule.batchId),
              eq(certificates.title, rule.title),
            )).limit(1);
          if (existing[0]) {
            await redis.set(dedupKey, 'true');
            continue;
          }

          let eligible = true;
          if (rule.trigger === 'ATTENDANCE_THRESHOLD') {
            eligible = await meetsAttendanceThreshold(rule.batchId, studentId, rule.thresholdPercent ?? 100);
          } else if (rule.trigger === 'SCORE_THRESHOLD') {
            eligible = await meetsScoreThreshold(rule.batchId, studentId, rule.thresholdPercent ?? 100);
          }
          if (!eligible) continue;

          const verificationCode = nanoid(12);
          const [row] = await db.insert(certificates).values({
            studentId,
            batchId: rule.batchId,
            batchName: batch.name,
            title: rule.title,
            description: `Auto-issued: ${rule.trigger === 'BATCH_COMPLETION' ? 'batch completion' : rule.trigger === 'ATTENDANCE_THRESHOLD' ? `attendance >= ${rule.thresholdPercent}%` : `score >= ${rule.thresholdPercent}%`}.`,
            trigger: rule.trigger,
            issuedBy: null,
            verificationCode,
          }).returning();

          await redis.set(dedupKey, 'true');

          try {
            await createNotification({
              userId: studentId,
              category: 'SYSTEM',
              type: 'CERTIFICATE_ISSUED',
              title: 'New certificate issued',
              message: `You've been awarded "${rule.title}".`,
              metadata: { certificateId: row.id },
              email: true,
            });
          } catch (err) {
            console.error('Error sending auto-certificate notification:', err);
          }
        }
      }
    } catch (e) {
      console.error('[Cron] Error in Certificate Auto-Issue job:', e);
    }
  });
}

async function meetsAttendanceThreshold(batchId: string, studentId: string, thresholdPercent: number): Promise<boolean> {
  const rows = await db.select({ status: attendanceRecords.status })
    .from(attendanceRecords)
    .innerJoin(classes, eq(attendanceRecords.classId, classes.id))
    .where(and(eq(classes.batchId, batchId), eq(attendanceRecords.studentId, studentId)));
  if (rows.length === 0) return false;
  const attended = rows.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
  return (attended / rows.length) * 100 >= thresholdPercent;
}

async function meetsScoreThreshold(batchId: string, studentId: string, thresholdPercent: number): Promise<boolean> {
  const rows = await db.select({ score: submissions.score, maxScore: exams.maxScore })
    .from(submissions)
    .innerJoin(exams, eq(submissions.examId, exams.id))
    .where(and(eq(exams.batchId, batchId), eq(submissions.studentId, studentId), isNotNull(submissions.score)));
  if (rows.length === 0) return false;
  const total = rows.reduce((sum, r) => sum + (r.maxScore || 0), 0);
  const scored = rows.reduce((sum, r) => sum + (r.score || 0), 0);
  if (total === 0) return false;
  return (scored / total) * 100 >= thresholdPercent;
}
