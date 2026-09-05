// Enforces "one active class at a time" per user. LiveKit already disconnects
// a *duplicate identity joining the same room* on its own (default SFU
// behavior) -- the gap this closes is a second device/tab joining a
// DIFFERENT room while classParticipantSessions still shows an open session
// elsewhere. Called from every join controller (teacher/student/parent/admin)
// right before minting a token.
import { db } from './db';
import { classParticipantSessions } from './schema';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { kickParticipant } from './liveKitServiceClient';
import { redis } from './redis';

export async function enforceSingleActiveClass(userId: string, role: string, newClassId: string): Promise<void> {
  try {
    const openSessions = await db.select().from(classParticipantSessions)
      .where(and(
        eq(classParticipantSessions.userId, userId),
        isNull(classParticipantSessions.leftAt),
        ne(classParticipantSessions.classId, newClassId),
      ));

    for (const session of openSessions) {
      const identity = `${userId}-${role.toLowerCase()}`;
      try {
        await kickParticipant(session.classId, identity);
      } catch (err) {
        console.error('[SingleActiveClass] Failed to kick stale room participant:', err);
      }

      // The LiveKit kick above only tears down the media room -- the old
      // tab's SEPARATE chat/whiteboard WebSocket (/classroom/stream, a raw
      // WS to chat-webhook-service, nothing to do with LiveKit) was a known
      // residual gap: it stayed open indefinitely with no cross-instance
      // kill wired up. Published on the same classroom:chat:${classId}
      // channel every such socket for this class already subscribes to
      // (ws-controllers.ts) -- the receiving end closes only the one
      // connection whose own user.id matches, never forwarded to anyone
      // else in the room as a chat/whiteboard event.
      try {
        await redis.publish(`classroom:chat:${session.classId}`, JSON.stringify({
          event: 'force_disconnect',
          userId,
          reason: 'joined_another_class',
        }));
      } catch (err) {
        console.error('[SingleActiveClass] Failed to publish force_disconnect:', err);
      }

      const leftAt = Date.now();
      await db.update(classParticipantSessions)
        .set({ leftAt, durationSeconds: Math.round((leftAt - session.joinedAt) / 1000) })
        .where(eq(classParticipantSessions.id, session.id))
        .catch((err) => console.error('[SingleActiveClass] Failed to close stale session row:', err));
    }
  } catch (err) {
    // Fail open -- never block a legitimate join because this check errored.
    console.error('[SingleActiveClass] enforceSingleActiveClass failed:', err);
  }
}
