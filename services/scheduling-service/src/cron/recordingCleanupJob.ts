import cron from 'node-cron';
import { db } from '../../../shared/db';
import { classes, classRecordings, whiteboardEvents } from '../../../shared/schema';
import { eq, and, isNotNull, sql } from 'drizzle-orm';
import { deleteS3Object } from '../../../shared/storageUrl';

// Exported for adminControllers.ts's manual "Delete Recording" action — same
// asset-wipe logic (S3 objects + class_recordings rows + recordingUrl), just
// triggered on demand by an admin instead of by the daily expiry sweep.
export async function deleteClassRecordingAssets(classId: string, urls: string[]) {
  // Best-effort per URL — the S3 object for one bad/legacy-Supabase url
  // shouldn't stop the rest from being wiped, and DB rows still get cleared
  // below regardless so a class doesn't stay stuck "not cleaned" forever
  // over a storage-side failure.
  for (const url of urls) {
    try {
      await deleteS3Object(url);
    } catch (e) {
      console.error(`[Recording Cleanup] Failed to delete S3 object for class ${classId} (${url}):`, e);
    }
  }
  await db.delete(classRecordings).where(eq(classRecordings.classId, classId));
  // Whiteboard content isn't a "recording" in the video-expiry sense the admin
  // is configuring here — only the video/audio assets and their DB rows are
  // wiped; chat/whiteboard history is left alone.
  await db.update(classes).set({ recordingUrl: null }).where(eq(classes.id, classId));
}

// Deletes recorded video/audio assets (Supabase Storage objects + class_recordings
// rows, and clears classes.recordingUrl) once a class's own recordingExpiryDays
// window has passed since it actually ended — anchored to endedAt (when the
// recording was really made), not scheduledFor, so a delayed/rescheduled class
// isn't cleaned up early. Runs once a day at a fixed time rather than polling, to
// keep this cheap and predictable instead of adding another hot-path timer.
export function startRecordingCleanupJob() {
  console.log('[Scheduling Service] Starting recording cleanup cron (daily at 03:00 server time)...');

  cron.schedule('0 3 * * *', async () => {
    try {
      const expired = await db.select({ id: classes.id, recordingUrl: classes.recordingUrl })
        .from(classes)
        .where(and(
          isNotNull(classes.endedAt),
          isNotNull(classes.recordingUrl),
          sql`${classes.endedAt} + (${classes.recordingExpiryDays} || ' days')::interval < now()`,
        ));

      if (expired.length > 0) {
        console.log(`[Recording Cleanup] ${expired.length} class(es) past their recording expiry — deleting assets.`);

        for (const cls of expired) {
          try {
            const trackRows = await db.select({ url: classRecordings.url }).from(classRecordings).where(eq(classRecordings.classId, cls.id));
            const urls = [...trackRows.map((r) => r.url), ...(cls.recordingUrl ? [cls.recordingUrl] : [])];
            await deleteClassRecordingAssets(cls.id, urls);
          } catch (e) {
            console.error(`[Recording Cleanup] Failed to clean up class ${cls.id}:`, e);
          }
        }
      }

      // Whiteboard replay history follows the same recordingExpiryDays window,
      // but independently of recordingUrl — a class can have whiteboard_events
      // with no video recording (recording disabled/failed) and those still
      // need to age out, so this isn't just piggybacking on `expired` above.
      const whiteboardExpired = await db.select({ id: classes.id })
        .from(classes)
        .where(and(
          isNotNull(classes.endedAt),
          sql`${classes.endedAt} + (${classes.recordingExpiryDays} || ' days')::interval < now()`,
        ));

      if (whiteboardExpired.length > 0) {
        for (const cls of whiteboardExpired) {
          try {
            await db.delete(whiteboardEvents).where(eq(whiteboardEvents.classId, cls.id));
          } catch (e) {
            console.error(`[Recording Cleanup] Failed to clean up whiteboard events for class ${cls.id}:`, e);
          }
        }
        console.log(`[Recording Cleanup] Checked whiteboard events for ${whiteboardExpired.length} expired class(es).`);
      }
    } catch (e) {
      console.error('[Cron] Error in Recording Cleanup job:', e);
    }
  });
}
