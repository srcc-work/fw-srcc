import cron from 'node-cron';
import { db } from '../../../shared/db';
import { classes, classEnrollments, users, studentRequests, batches, batchStudents, admins, timetables, classParticipantSessions } from '../../../shared/schema';
import { createBulkNotifications, createNotification } from '../../../shared/notificationHelper';
import { eq, and, sql, isNull } from 'drizzle-orm';
import { redis } from '../../../shared/redis';

// Attendance Session Finalizer (Runs every 10 minutes) — pulled out as its own
// entry point rather than bundled into startNotificationJobs() below, since
// that function's other 4 jobs are unreviewed/still dead (never called) and
// this one shouldn't wait on re-enabling all of them together. Called
// directly from index.ts's onStart hook.
export function startAttendanceFinalizer() {
  console.log('[Scheduling Service] Starting attendance session finalizer...');

  // Closes any class_participant_sessions rows still open (leftAt IS NULL) for
  // classes that have already COMPLETED — covers the case where a participant's
  // browser/tab closed without a clean LiveKit participant_left event ever
  // reaching handleSystemEvent() (ws-handler.ts). Without this, an abandoned
  // open session would otherwise read as "still in progress" indefinitely when
  // computing attendance percentages. Self-limiting: once a row is closed it
  // never matches this query again, no separate dedup key needed.
  cron.schedule('*/10 * * * *', async () => {
    try {
      const completedClasses = await db.select().from(classes)
        .where(and(eq(classes.status, 'COMPLETED'), sql`${classes.endedAt} IS NOT NULL`));

      for (const cls of completedClasses) {
        if (!cls.endedAt) continue;
        const endedAtMs = cls.endedAt.getTime();

        const openSessions = await db.select().from(classParticipantSessions)
          .where(and(
            eq(classParticipantSessions.classId, cls.id),
            isNull(classParticipantSessions.leftAt),
          ));

        for (const session of openSessions) {
          const leftAt = Math.max(endedAtMs, session.joinedAt);
          const durationSeconds = Math.round((leftAt - session.joinedAt) / 1000);
          await db.update(classParticipantSessions)
            .set({ leftAt, durationSeconds })
            .where(eq(classParticipantSessions.id, session.id));
        }
      }
    } catch (e) {
      console.error('[Cron] Error in Attendance Session Finalizer:', e);
    }
  });
}

// Start all background jobs — NOTE: not currently called from index.ts
// (still commented out there). These 4 jobs pre-date this session's changes
// and haven't been reviewed for duplication against the live setInterval
// jobs in index.ts; leave disabled until that's done separately.
export function startNotificationJobs() {
  console.log('[Scheduling Service] Starting notification cron jobs...');

  // 1. Class Go-Live Notifier (Runs every 1 minute)
  cron.schedule('* * * * *', async () => {
    try {
      // Find classes that are ACTIVE, but we haven't notified for yet
      const ongoingClasses = await db.select()
        .from(classes)
        .where(eq(classes.status, 'ACTIVE'));

      for (const cls of ongoingClasses) {
        const notifKey = `notified:live:${cls.id}`;
        const alreadyNotified = await redis.get(notifKey);
        
        if (!alreadyNotified) {
          // Get enrolled students from classEnrollments first
          const enrollments = await db.select({ studentId: classEnrollments.studentId })
            .from(classEnrollments)
            .where(eq(classEnrollments.classId, cls.id));

          let studentIds = enrollments.map(e => e.studentId);

          // If no classEnrollments, look up via timetables -> batchStudents
          if (studentIds.length === 0) {
            const ttRows = await db.select({ batchId: timetables.batchId })
              .from(timetables)
              .where(eq(timetables.classId, cls.id));
            if (ttRows.length > 0 && ttRows[0].batchId) {
              const bsRows = await db.select({ studentId: batchStudents.studentId })
                .from(batchStudents)
                .where(eq(batchStudents.batchId, ttRows[0].batchId));
              studentIds = bsRows.map(s => s.studentId);
            }
          }
          
          if (studentIds.length > 0) {
            await createBulkNotifications(studentIds, {
              category: 'CLASS',
              type: 'CLASS_LIVE',
              title: 'Class is Live!',
              message: `Your class "${cls.title}" has started. Join now!`,
              metadata: { classId: cls.id }
            });
          }

          // Notify the teacher too
          if (cls.teacherId) {
            await createNotification({
              userId: cls.teacherId,
              category: 'CLASS',
              type: 'CLASS_LIVE',
              title: 'Your class is Live!',
              message: `Your class "${cls.title}" is now active. Students are joining.`,
              metadata: { classId: cls.id }
            });
          }

          await redis.set(notifKey, 'true');
        }
      }
    } catch (e) {
      console.error('[Cron] Error in Class Go-Live Notifier:', e);
    }
  });

  // 2.5 Class About to Start Notifier (Runs every 1 minute)
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date().getTime();
      
      const upcomingClasses = await db.select()
        .from(classes); // In a production env, filter by status PENDING/APPROVED. For now, fetch and filter in memory to avoid Drizzle date query complexities.

      for (const cls of upcomingClasses) {
        if (!cls.scheduledFor || (cls.status !== 'PENDING' && cls.status !== 'APPROVED')) continue;
        
        const startTime = cls.scheduledFor.getTime();
        const diffMs = startTime - now;

        // If class is starting within exactly 5 minutes (between 4 and 6 minutes)
        if (diffMs > 4 * 60000 && diffMs <= 6 * 60000) {
          const notifKey = `notified:upcoming:${cls.id}`;
          const alreadyNotified = await redis.get(notifKey);
          
          if (!alreadyNotified) {
            // Get enrolled students
            const enrollments = await db.select({ studentId: classEnrollments.studentId })
              .from(classEnrollments)
              .where(eq(classEnrollments.classId, cls.id));

            let studentIds = enrollments.map(e => e.studentId);

            if (studentIds.length === 0) {
              const ttRows = await db.select({ batchId: timetables.batchId })
                .from(timetables)
                .where(eq(timetables.classId, cls.id));
              if (ttRows.length > 0 && ttRows[0].batchId) {
                const bsRows = await db.select({ studentId: batchStudents.studentId })
                  .from(batchStudents)
                  .where(eq(batchStudents.batchId, ttRows[0].batchId));
                studentIds = bsRows.map(s => s.studentId);
              }
            }

            if (studentIds.length > 0) {
              await createBulkNotifications(studentIds, {
                category: 'CLASS',
                type: 'CLASS_STARTING_SOON',
                title: 'Class Starting Soon',
                message: `Your class "${cls.title}" starts in 5 minutes! Get ready.`,
                metadata: { classId: cls.id }
              });
            }

            if (cls.teacherId) {
              await createNotification({
                userId: cls.teacherId,
                category: 'CLASS',
                type: 'CLASS_STARTING_SOON',
                title: 'Class Starting Soon',
                message: `Your class "${cls.title}" starts in 5 minutes! Prepare to launch the session.`,
                metadata: { classId: cls.id }
              });
            }

            await redis.set(notifKey, 'true', 'EX', 86400);
          }
        }
      }
    } catch (e) {
      console.error('[Cron] Error in Upcoming Class Notifier:', e);
    }
  });

  // 3. Pending Requests Digest for Admins (Runs daily at 9:00 AM)
  cron.schedule('0 9 * * *', async () => {
    try {
      const pendingRows = await db.select({ cnt: sql<number>`count(*)::int` })
        .from(studentRequests)
        .where(eq(studentRequests.status, 'pending'));
      const pendingCount = pendingRows[0]?.cnt || 0;

      if (pendingCount > 0) {
        const adminRows = await db.select({ id: admins.id }).from(admins);
        const adminIds = adminRows.map(r => r.id);

        if (adminIds.length > 0) {
          await createBulkNotifications(adminIds, {
            category: 'SYSTEM',
            type: 'DAILY_DIGEST',
            title: 'Pending Student Requests',
            message: `There are ${pendingCount} pending student request(s) awaiting teacher assignment. Review them in the admin portal.`,
            metadata: { pendingCount }
          });
        }
      }
    } catch (e) {
      console.error('[Cron] Error in Pending Requests Digest:', e);
    }
  });

  // 4. Daily Schedule Reminder for Students & Teachers (Runs daily at 8:00 AM)
  cron.schedule('0 8 * * *', async () => {
    try {
      const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });

      // Find all active batches
      const allBatches = await db.select().from(batches);

      for (const batch of allBatches) {
        const avail = JSON.parse(batch.availability || '{}');
        const todaySlot = avail[today];

        if (!todaySlot || !todaySlot.enabled) continue;

        // Notify the teacher
        const dedupKey = `notified:schedule:${batch.id}:${new Date().toISOString().slice(0, 10)}`;
        const alreadyNotified = await redis.get(dedupKey);
        if (alreadyNotified) continue;

        await createNotification({
          userId: batch.teacherId,
          category: 'SCHEDULE',
          type: 'DAILY_SCHEDULE',
          title: 'Today\'s Schedule',
          message: `You have "${batch.name}" today from ${todaySlot.from} to ${todaySlot.to}.`,
          metadata: { batchId: batch.id, day: today, from: todaySlot.from, to: todaySlot.to }
        });

        // Notify all students in the batch
        const studentRows = await db.select({ studentId: batchStudents.studentId })
          .from(batchStudents)
          .where(eq(batchStudents.batchId, batch.id));

        if (studentRows.length > 0) {
          await createBulkNotifications(studentRows.map(s => s.studentId), {
            category: 'SCHEDULE',
            type: 'DAILY_SCHEDULE',
            title: 'Today\'s Class',
            message: `You have "${batch.name}" today from ${todaySlot.from} to ${todaySlot.to}. Be prepared!`,
            metadata: { batchId: batch.id, day: today, from: todaySlot.from, to: todaySlot.to }
          });
        }

        await redis.set(dedupKey, 'true', 'EX', 86400); // expires in 24h
      }
    } catch (e) {
      console.error('[Cron] Error in Daily Schedule Reminder:', e);
    }
  });

  // 5. Weekly Summary for Students (Runs every Sunday at 6 PM)
  cron.schedule('0 18 * * 0', async () => {
    try {
      // Get all students in batches
      const studentsInBatches = await db.select({
        studentId: batchStudents.studentId,
      }).from(batchStudents);

      const uniqueStudentIds = [...new Set(studentsInBatches.map(s => s.studentId))];

      for (const studentId of uniqueStudentIds) {
        const studentBatchRows = await db.select({
          batchName: batches.name,
          subject: batches.subject,
        })
        .from(batchStudents)
        .innerJoin(batches, eq(batchStudents.batchId, batches.id))
        .where(eq(batchStudents.studentId, studentId));

        const subjects = studentBatchRows.map(b => b.subject).join(', ');

        await createNotification({
          userId: studentId,
          category: 'SYSTEM',
          type: 'WEEKLY_SUMMARY',
          title: 'Your Weekly Summary',
          message: `You are enrolled in ${studentBatchRows.length} batch(es): ${subjects}. Keep up the great work this week!`,
          metadata: { batchCount: studentBatchRows.length }
        });
      }
    } catch (e) {
      console.error('[Cron] Error in Weekly Summary:', e);
    }
  });
}
