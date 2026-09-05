// One-off: force-close a specific class stuck in status ACTIVE (teacher's app
// crashed/lost network before ever calling endClass). Mirrors the DB-side half
// of recording-service's closeAbandonedClass (index.ts) — skips the Redis-
// backed queue cancellation since this environment has no local Redis and a
// QA test class like this one won't have anything queued anyway.
import { db } from '../shared/db';
import { classes, timetables, recordingIncidents } from '../shared/schema';
import { eq } from 'drizzle-orm';
import { RoomServiceClient } from 'livekit-server-sdk';

const CLASS_ID = process.argv[2];
if (!CLASS_ID) {
  console.error('Usage: bun run close-stuck-class.ts <classId>');
  process.exit(1);
}

async function run() {
  const livekitUrl = process.env.LIVEKIT_URL || '';
  const livekitHost = livekitUrl.replace('wss://', 'https://').replace('ws://', 'http://');
  const roomService = new RoomServiceClient(livekitHost, process.env.LIVEKIT_API_KEY || '', process.env.LIVEKIT_API_SECRET || '');

  try {
    await roomService.deleteRoom(CLASS_ID);
    console.log(`LiveKit room ${CLASS_ID} deleted.`);
  } catch (err: any) {
    console.warn(`Room delete (may already be gone): ${err.message}`);
  }

  const endedAt = new Date();
  await db.update(classes).set({ status: 'COMPLETED', endedAt }).where(eq(classes.id, CLASS_ID));
  await db.update(timetables).set({ status: 'COMPLETED' }).where(eq(timetables.classId, CLASS_ID));
  await db.insert(recordingIncidents).values({
    classId: CLASS_ID,
    participantIdentity: 'system',
    incidentType: 'AUTO_CLOSED_ABANDONED',
    metadata: JSON.stringify({ reason: 'Manually closed — stuck ACTIVE for 2+ days', closedAt: endedAt.getTime() }),
    resolved: true,
  });

  console.log(`Class ${CLASS_ID} marked COMPLETED.`);
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
