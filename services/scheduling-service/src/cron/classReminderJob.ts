import cron from 'node-cron';
import { and, eq, gt, inArray, lte } from 'drizzle-orm';
import { db } from '../../../shared/db';
import { batchStudents, classEnrollments, classes } from '../../../shared/schema';
import { createBulkNotifications } from '../../../shared/notificationHelper';
import { redis } from '../../../shared/redis';

/** Tells students and the teacher that a class starts within 15 minutes, once.
 * Students come from the batch: class_enrollments is only filled when a student
 * joins, so on its own it is empty before the class. */
export async function sendClassReminders(now = new Date()): Promise<number> {
  const soon = await db.select().from(classes).where(and(
    gt(classes.scheduledFor, now), lte(classes.scheduledFor, new Date(now.getTime() + 15 * 60_000)),
    inArray(classes.status, ['APPROVED', 'ACTIVE']), eq(classes.isEvaluation, false)));
  let sent = 0;
  for (const c of soon) {
    // The start time is in the key, so a class moved to a new time is announced again.
    // If Redis is down this throws and nothing is sent, rather than sending every minute.
    if (await redis.set(`notified:upcoming:${c.id}:${c.scheduledFor.getTime()}`, '1', 'EX', 86400, 'NX') !== 'OK') continue;
    const [batch, joined] = await Promise.all([
      c.batchId ? db.select({ id: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, c.batchId)) : [],
      db.select({ id: classEnrollments.studentId }).from(classEnrollments).where(eq(classEnrollments.classId, c.id)),
    ]);
    const time = c.scheduledFor.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
    const place = c.mode === 'OFFLINE' ? ` in ${c.roomName || 'the classroom'}` : ' online';
    await createBulkNotifications([...batch, ...joined].map((s) => s.id).concat(c.teacherId), {
      category: 'CLASS', type: 'UPCOMING_CLASS', title: 'Class starting soon',
      message: `"${c.title}" starts at ${time}${place}.`, metadata: { classId: c.id }, email: true,
    });
    sent++;
  }
  return sent;
}

export function startClassReminderJob() {
  cron.schedule('* * * * *', () => sendClassReminders().catch((err) => console.error('[Cron] Class reminders failed:', err)));
}
