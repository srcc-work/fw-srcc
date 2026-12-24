import { redis } from '../../shared/redis';
import { verifyToken } from '../../shared/authMiddleware';
import { db } from '../../shared/db';
import { messages, users } from '../../shared/schema';
import { eq, asc } from 'drizzle-orm';
import { handleChatMessage, validateChatConnection, flushWhiteboardBatch, clearSyncCoalesce } from './ws-handler';
import { LIVE_CHANNEL, hears, type LiveChange } from '../../shared/liveSync';
import { signRecordingUrl } from '../../shared/storageUrl';

// Attachment content is stored as raw object `path` (private bucket) - sign
// a fresh short-lived URL into it whenever it's actually sent to a client.
// Anything that isn't a valid __attachment JSON payload passes through as-is.
async function signAttachmentContent(content: string): Promise<string> {
  try {
    const parsed = JSON.parse(content);
    if (parsed && parsed.__attachment && typeof parsed.path === 'string') {
      return JSON.stringify({ ...parsed, url: await signRecordingUrl(parsed.path) });
    }
  } catch {}
  return content;
}

export const notificationsStream = {
  async open(ws: any) {
    const token = ws.data.query?.token;
    if (!token) {
      ws.close();
      return;
    }

    let user;
    try {
      user = await verifyToken(`Bearer ${token}`);
    } catch (err) {
      console.error('notifSock auth error:', err);
      ws.close();
      return;
    }

    // Redis pub/sub is how a new notification actually reaches this socket in
    // real time - but a Redis outage shouldn't take down an already-authed
    // connection (every other Redis call site in this codebase is
    // best-effort, see shared/redis.ts). Without this, a Redis hiccup closed
    // the socket, the client's reconnect timer fired again a second later,
    // subscribe failed again instantly (connection refused, not a slow
    // timeout) - an infinite open/close loop instead of a degraded (no
    // live-push, but stable) connection.
    try {
      const channel = `notifications:${user.id}`;
      const subClient = redis.duplicate({ enableOfflineQueue: true });
      ws.data.subClient = subClient;
      await subClient.subscribe(channel, LIVE_CHANNEL);
      subClient.on('message', (chan: string, message: string) => {
        if (chan === channel) {
          ws.send(message);
        } else if (chan === LIVE_CHANNEL) {
          const change = JSON.parse(message) as LiveChange;
          if (hears(change, user)) ws.send(JSON.stringify({ type: 'changed', area: change.area }));
        }
      });
    } catch (err) {
      console.warn('notifSock: Redis subscribe unavailable, continuing without live push:', (err as any)?.message);
    }
  },
  message(ws: any, message: string) {
    // Ignore ping messages
  },
  close(ws: any) {
    if (ws.data.subClient) {
      ws.data.subClient.quit();
    }
  }
};

export const inboxStream = {
  async open(ws: any) {
    const token = ws.data.query?.token;
    if (!token) {
      ws.close();
      return;
    }

    let user;
    try {
      user = await verifyToken(`Bearer ${token}`);
    } catch (err) {
      console.error('inboxSock auth error:', err);
      ws.close();
      return;
    }

    try {
      const channel = `chat:user:${user.id}`;
      const subClient = redis.duplicate({ enableOfflineQueue: true });
      ws.data.subClient = subClient;
      await subClient.subscribe(channel);
      subClient.on('message', (chan: string, message: string) => {
        if (chan === channel) {
          ws.send(message);
        }
      });
    } catch (err) {
      console.warn('inboxSock: Redis subscribe unavailable, continuing without live push:', (err as any)?.message);
    }
  },
  message(ws: any, message: string) {
    // Ignore ping messages
  },
  close(ws: any) {
    if (ws.data.subClient) {
      ws.data.subClient.quit();
    }
  }
};

export const classroomStream = {
  async open(ws: any) {
    try {
      const token = ws.data.query?.token;
      const classId = ws.data.query?.classId;
      const sessionId = ws.data.query?.sessionId || null;

      if (!token || !classId) {
        ws.close();
        return;
      }

      const user = await validateChatConnection(token, classId);

      // Save data for the message handler
      ws.data.user = user;
      ws.data.classId = classId;
      ws.data.sessionId = sessionId;

      // Fetch and send history
      try {
        const history = await db
          .select({
            id: messages.id,
            content: messages.content,
            createdAt: messages.createdAt,
            senderId: messages.senderId,
            senderName: users.fullName,
            sessionId: messages.sessionId
          })
          .from(messages)
          .leftJoin(users, eq(messages.senderId, users.id))
          .where(
            sessionId
              ? eq(messages.sessionId, sessionId)
              : eq(messages.classId, classId)
          )
          .orderBy(asc(messages.createdAt))
          .limit(200);

        ws.send(JSON.stringify({
          event: 'chat_history',
          messages: await Promise.all(history.map(async (m: any) => ({
            event: 'chat_message',
            senderId: m.senderId,
            senderName: m.senderName,
            content: await signAttachmentContent(m.content),
            timestamp: new Date(m.createdAt).toISOString(),
            id: m.id,
          })))
        }));
      } catch (err) {
        console.error('[WS] Failed to send chat history:', err);
      }

      // Subscribe to Redis for broadcasts, plus this user's own private poll-
      // result channel (see poll-handler.ts's finalizePoll) - same private-
      // channel idiom notificationsStream/inboxStream already use above, just
      // a second channel on the one duplicated connection rather than a
      // second socket. A Redis outage here degrades to no cross-instance
      // chat/poll relay, not a closed connection (see notificationsStream).
      try {
        const channel = `classroom:chat:${classId}`;
        const pollChannel = `classroom:poll:${classId}:${user.id}`;
        const subClient = redis.duplicate({ enableOfflineQueue: true });
        ws.data.subClient = subClient;

        await subClient.subscribe(channel, pollChannel);
        subClient.on('message', (chan: string, message: string) => {
          if (chan !== channel && chan !== pollChannel) return;
          // Cross-instance kill for enforceSingleActiveClass (roomSessionGuard.ts):
          // this user just joined a DIFFERENT class elsewhere, so this stale
          // connection's tab needs to actually disconnect, not just lose its
          // LiveKit room (that's handled separately, via kickParticipant).
          // Internal control message -- never forwarded to the client as a
          // chat/whiteboard event, and every OTHER connection in this room
          // ignores it since the userId won't match theirs.
          try {
            const parsed = JSON.parse(message);
            if (parsed.event === 'force_disconnect') {
              if (parsed.userId === user.id) ws.close();
              return;
            }
          } catch {}
          ws.send(message);
        });
      } catch (err) {
        console.warn('classroomSock: Redis subscribe unavailable, continuing without cross-instance relay:', (err as any)?.message);
      }
    } catch (err: any) {
      console.error(`[WS Join Rejected]:`, err.message);
      ws.send(JSON.stringify({ event: 'error', message: err.message }));
      ws.close();
    }
  },
  message(ws: any, message: string) {
    handleChatMessage(ws, message);
  },
  close(ws: any) {
    if (ws.data.subClient) {
      ws.data.subClient.quit();
    }
    if (ws.data.classId) {
      const batchKey = `${ws.data.classId}:${ws.data.sessionId || 'default'}`;
      flushWhiteboardBatch(batchKey).catch((err) => console.error('Failed to flush batch on disconnect:', err));
      // Drop the coalesced-sync row pointer for this session - otherwise a
      // teacher rejoining later (new WS connection, same classId+sessionId
      // is unlikely but not impossible on a rejoin) would keep overwriting a
      // stale row instead of starting a fresh one after the gap.
      clearSyncCoalesce(batchKey);
    }
  }
};
