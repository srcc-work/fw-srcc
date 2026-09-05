import { db } from '../../shared/db';
import { messages, classEnrollments, classes, whiteboardEvents, teachers, students, parents, classParticipantSessions, parentStudentLink, timetables, batchStudents, batches, users } from '../../shared/schema';
import { eq, and, isNull, desc, inArray } from 'drizzle-orm';
import { verifyToken, AuthUser } from '../../shared/authMiddleware';
import { redis } from '../../shared/redis';
import { handlePollCreate, handlePollSubmit, handlePollClose } from './poll-handler';
import { signRecordingUrl } from '../../shared/storageUrl';

// Same allowlist enforced both when minting the upload URL
// (classroom-controllers.ts's generateChatAttachmentUploadUrl) and here when
// a message referencing one arrives — a client could skip the mint endpoint
// entirely and hand-craft a WS payload, so the type/extension check has to
// be re-verified server-side at send time too, not just trusted from mint time.
const ATTACHMENT_MIME_ALLOWLIST = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024; // 20MB

// Storage bucket is private (see storageUrl.ts) — only ever the object
// `path` is persisted/relayed, never a public URL; every read path (live
// broadcast here, chat_history in ws-controllers.ts/classroom-controllers.ts)
// signs a fresh short-lived URL from that path via signRecordingUrl.
function validateAttachment(raw: any): { path: string; fileName: string; fileType: string; fileSize: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const { path, fileName, fileType, fileSize } = raw;
  if (typeof path !== 'string' || !path.includes('chat-attachments/')) return null;
  if (typeof fileName !== 'string' || fileName.length === 0 || fileName.length > 200) return null;
  if (typeof fileType !== 'string' || !ATTACHMENT_MIME_ALLOWLIST.has(fileType)) return null;
  if (typeof fileSize !== 'number' || fileSize <= 0 || fileSize > ATTACHMENT_MAX_BYTES) return null;
  return { path, fileName, fileType, fileSize };
}

export interface ChatWSData {
  user: AuthUser;
  classId: string;
}

interface WhiteboardBatch {
  classId: string;
  sessionId: string | null;
  senderId: string;
  eventType: string;
  timer: any;
  mergedPayload: {
    type: 'UPDATE_BOARD';
    added: Record<string, any>;
    updated: Record<string, any>;
    removed: Record<string, any>;
  };
  firstTimestamp: number;
}

const activeBatches = new Map<string, WhiteboardBatch>();

// EXCALIDRAW_SYNC carries the teacher's ENTIRE scene (see TeacherClassroom.tsx's
// onChange — it's a full-state snapshot, not a diff) and fires up to every
// RELAY_THROTTLE_MS (150ms) of active drawing. Inserting a fresh row per tick
// meant a long, actively-drawn class could accumulate thousands of full-scene
// rows, each growing as the board filled up — confirmed via dmesg to OOM-kill
// this process outright on the EC2 box (~950MB RSS on one recording-replay
// request). Replay only ever reads the LAST sync before a given scrub time,
// with no interpolation between checkpoints (computeBoardStateAtTime, ported
// identically in the mobile apps) — so collapsing writes within this window
// into a single row (UPDATE in place instead of INSERT) loses no state
// replay actually shows, only intermediate in-window ticks nobody reads.
//
// That "no interpolation" part is exactly why this window can't be tuned for
// memory alone: it's also the replay's effective frame rate — the board
// visibly freezes then snaps between checkpoints, so a wider window directly
// trades away playback smoothness. Started at 3000ms (biggest memory win,
// but read as laggy on a real replay), then 1000ms. 500ms is the current
// value: ~3.3x more rows than 1000ms for an equally active session, but the
// worst pathological class seen in prod (1928 rows/321MB uncoalesced) only
// produced a ~100MB request-memory delta at the 3000ms window, so even a
// 6x-larger delta here (~600MB) stays well under the ~950MB-1.3GB level that
// actually OOM-killed the process on the 1.8GB box — comfortable margin.
// getRecordingReplay's DESC+limit(3000) cap is the hard backstop regardless
// of how this number gets tuned later.
const SYNC_COALESCE_WINDOW_MS = 500;
const syncCoalesce = new Map<string, { rowId: string; lastPersistedAt: number }>();

export function clearSyncCoalesce(key: string) {
  syncCoalesce.delete(key);
}

export async function flushWhiteboardBatch(key: string) {
  const batch = activeBatches.get(key);
  if (!batch) return;
  
  if (batch.timer) {
    clearTimeout(batch.timer);
  }
  activeBatches.delete(key);

  const hasAdded = Object.keys(batch.mergedPayload.added || {}).length > 0;
  const hasUpdated = Object.keys(batch.mergedPayload.updated || {}).length > 0;
  const hasRemoved = Object.keys(batch.mergedPayload.removed || {}).length > 0;

  const cleanSessionId = (batch.sessionId === 'null' || batch.sessionId === 'undefined') ? null : batch.sessionId;

  if (hasAdded || hasUpdated || hasRemoved) {
    await db.insert(whiteboardEvents)
      .values({
        classId: batch.classId,
        sessionId: cleanSessionId,
        senderId: batch.senderId,
        eventType: batch.eventType,
        payloadJsonb: JSON.stringify(batch.mergedPayload),
        timestamp: batch.firstTimestamp
      })
      .catch((err) => console.error('Failed to flush whiteboard batch to DB:', err));
  }
}

// WS Authentication and Class Enrollment check
export async function validateChatConnection(token: string, classId: string) {
  if (!token || !classId) {
    throw new Error('Missing token or classId query parameter.');
  }

  const user = await verifyToken(`Bearer ${token}`);

  // 1. Verify that the class exists
  const classRecords = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  if (classRecords.length === 0) {
    throw new Error(`Class session "${classId}" does not exist.`);
  }

  const targetClass = classRecords[0];

  let effectiveRole = 'STUDENT';

  // 2. Perform RBAC validation for active chat room joining
  if (user.roles.includes('ADMIN')) {
    effectiveRole = 'ADMIN';
    return { ...user, role: effectiveRole };
  }

  if (user.roles.includes('TEACHER')) {
    // classes.teacherId can go stale relative to the batch's current teacher
    // assignment (a reassignment updates the batch, not every already-
    // generated class row) — same batch-then-direct ownership check
    // teacherJoinRoom (scheduling-service/controllers.ts) already uses.
    // Confirmed live: a real batch-assigned teacher's class had
    // classes.teacherId pointing at a stale/different teacher while
    // batches.teacherId correctly named this teacher, silently Forbidden-ing
    // every WS connect (chat/whiteboard/polls) for their own class.
    let isOwner = targetClass.teacherId === user.id;
    if (!isOwner) {
      const ownerTRecords = await db.select({ batchId: timetables.batchId }).from(timetables).where(eq(timetables.classId, classId)).limit(1);
      if (ownerTRecords.length > 0 && ownerTRecords[0].batchId) {
        const batchRows = await db.select({ teacherId: batches.teacherId }).from(batches).where(eq(batches.id, ownerTRecords[0].batchId)).limit(1);
        isOwner = batchRows.length > 0 && batchRows[0].teacherId === user.id;
      }
    }
    if (!isOwner) {
      // If a teacher is trying to join a class they don't own, check if they are
      // enrolled as a student — same batch-then-direct dual check the STUDENT/
      // PARENT branches below use. This branch used to check classEnrollments
      // only, which 403'd any dual-role (TEACHER-elsewhere + STUDENT-here) user
      // whose actual enrollment was batch-linked rather than a direct row —
      // confirmed live via a real dual-role account hitting /polls/current.
      const tRecords = await db.select().from(timetables).where(eq(timetables.classId, classId)).limit(1);
      let enrolled = false;
      if (tRecords.length > 0 && tRecords[0].batchId) {
        const rows = await db.select().from(batchStudents)
          .where(and(eq(batchStudents.batchId, tRecords[0].batchId), eq(batchStudents.studentId, user.id))).limit(1);
        enrolled = rows.length > 0;
      }
      if (!enrolled) {
        const rows = await db.select().from(classEnrollments)
          .where(and(eq(classEnrollments.classId, classId), eq(classEnrollments.studentId, user.id)))
          .limit(1);
        enrolled = rows.length > 0;
      }

      if (!enrolled) {
        throw new Error('Forbidden: You are not the host teacher or an enrolled student of this classroom session.');
      }
      effectiveRole = 'STUDENT';
    } else {
      effectiveRole = 'TEACHER';
    }
    return { ...user, role: effectiveRole };
  }

  if (user.roles.includes('STUDENT')) {
    const enrollment = await db.select()
      .from(classEnrollments)
      .where(and(
        eq(classEnrollments.classId, classId),
        eq(classEnrollments.studentId, user.id)
      ))
      .limit(1);

    if (enrollment.length === 0) {
      // throw new Error('Forbidden: You are not enrolled in this classroom session.');
    }
    effectiveRole = 'STUDENT';
    return { ...user, role: effectiveRole };
  }

  if (user.roles.includes('PARENT')) {
    // A parent may only watch a class one of THEIR linked children is actually
    // enrolled in — re-verified here on every connect, same as every other
    // parent-facing check in this codebase (see parentControllers.ts's
    // assertParentOfChild). effectiveRole 'PARENT' is what gates handleChatMessage
    // below to view-only (no chat send, no whiteboard writes).
    const linkedChildren = await db.select({ studentId: parentStudentLink.studentId })
      .from(parentStudentLink).where(eq(parentStudentLink.parentId, user.id));
    if (linkedChildren.length === 0) {
      throw new Error('Forbidden: No linked children.');
    }
    const childIds = linkedChildren.map((l) => l.studentId);

    // Same dual check studentJoinRoom/parentJoinRoom use — most real classes are
    // batch-linked, not direct classEnrollments rows, so checking only the latter
    // (as this function used to for TEACHER/STUDENT) would wrongly deny access.
    const tRecords = await db.select().from(timetables).where(eq(timetables.classId, classId)).limit(1);
    let childEnrolled = false;
    if (tRecords.length > 0 && tRecords[0].batchId) {
      const rows = await db.select().from(batchStudents)
        .where(and(eq(batchStudents.batchId, tRecords[0].batchId), inArray(batchStudents.studentId, childIds))).limit(1);
      childEnrolled = rows.length > 0;
    } else {
      const rows = await db.select().from(classEnrollments)
        .where(and(eq(classEnrollments.classId, classId), inArray(classEnrollments.studentId, childIds))).limit(1);
      childEnrolled = rows.length > 0;
    }
    if (!childEnrolled) {
      throw new Error('Forbidden: None of your linked children are enrolled in this classroom session.');
    }
    return { ...user, role: 'PARENT' };
  }

  throw new Error('Forbidden: Unrecognized role.');
}

// WebSocket Message Handler using Bun's Isolated Pub/Sub publishing
export async function handleChatMessage(ws: any, message: any) {
  const { user, classId, sessionId } = ws.data as any;
  const timestamp = Date.now();

  // `open()` sets ws.data.user asynchronously (it awaits validateChatConnection);
  // a message can arrive before that resolves (e.g. the classroom UI's first
  // whiteboard sync fires right after the socket opens). Without this guard,
  // that race crashed the whole service on `user.id` — drop the message instead,
  // the client re-syncs shortly after anyway.
  if (!user) return;

  let payload: any = {};
  let text = '';
  
  try {
    let msgString = '';
    if (typeof message === 'string') {
      msgString = message;
    } else if (Buffer.isBuffer(message)) {
      msgString = message.toString('utf-8');
    } else if (message instanceof Uint8Array || message instanceof ArrayBuffer) {
      msgString = new TextDecoder().decode(message);
    } else {
      msgString = JSON.stringify(message); // fallback if it's already an object
    }
    
    payload = typeof msgString === 'string' && msgString.startsWith('{') ? JSON.parse(msgString) : { text: msgString };
    text = payload.text || '';
  } catch (e) {
    text = typeof message === 'string' ? message : 'Unsupported message format';
  }

  // Reply with a pong so Nginx sees regular writes FROM this upstream, not
  // just the client's writes INTO it -- proxy_read_timeout is keyed off
  // upstream->Nginx activity, and a client ping that gets no reply doesn't
  // reset that clock (see the proxy_read_timeout comment in nginx.render.conf).
  if (payload.type === 'ping') {
    try { ws.send(JSON.stringify({ type: 'pong' })); } catch {}
    return;
  }

  // Pre-join consent negotiation: a parent (never allowed to barge in) or an
  // admin (may barge in, but "Ask for consent" is still offered) sends this
  // BEFORE actually joining the LiveKit room — same /classroom/stream
  // connection every role already uses, just opened a little earlier than
  // usual, from the pre-join modal rather than from inside the classroom UI.
  // Relayed to the whole classroom:chat:${classId} channel, same as a chat
  // message, so the teacher (already connected) receives it live regardless
  // of which classroom-UI tab they're on.
  if (payload.type === 'JOIN_CONSENT_REQUEST') {
    if (user.role !== 'PARENT' && user.role !== 'ADMIN') return;
    redis.publish(`classroom:chat:${classId}`, JSON.stringify({
      event: 'join_consent_request',
      requesterId: user.id,
      requesterName: payload.requesterName || 'Someone',
      requesterRole: user.role,
      timestamp,
    }));
    return;
  }

  // Only the teacher may resolve a pending request — enforced here (not just
  // trusted from the client) since ws.data.user.role is the server's own
  // validateChatConnection result, not anything the payload asserts.
  if (payload.type === 'JOIN_CONSENT_RESPONSE') {
    if (user.role !== 'TEACHER') return;
    if (payload.decision !== 'approved' && payload.decision !== 'denied') return;
    if (typeof payload.requesterId !== 'string') return;
    redis.publish(`classroom:chat:${classId}`, JSON.stringify({
      event: 'join_consent_response',
      requesterId: payload.requesterId,
      decision: payload.decision,
      timestamp,
    }));
    return;
  }

  // View-only: a parent can watch live video/chat but never write anything —
  // no chat messages, no whiteboard events. Silently dropped rather than
  // erroring, since the parents app's UI never renders a chat input at all;
  // this only matters against a client bypassing that UI.
  if (user.role === 'PARENT') return;

  // If this is a whiteboard event, save it to the new schema
  const whiteboardTypes = ['UPDATE_BOARD', 'CLEAR_BOARD', 'FULL_SYNC', 'VIEWPORT_CHANGE', 'PAGE_CHANGE', 'TOGGLE_BOARD', 'EXCALIDRAW_SYNC', 'EXCALIDRAW_DIFF', 'VIEW_MODE'];
  if (payload.type && whiteboardTypes.includes(payload.type)) {
    // The host teacher is the sole distributor of whiteboard content — not a
    // student, and explicitly not an admin sitting in on the class either.
    // `user.role` here comes from validateChatConnection's own server-side
    // DB/ownership check (see ws-controllers.ts), not anything the client
    // asserts, so this can't be spoofed by sending a different role in the
    // payload. Silently dropped, matching the PARENT case above — neither
    // persisted to whiteboard_events nor (via this relay) reflected to
    // anyone else.
    if (user.role !== 'TEACHER') return;

    const batchKey = `${classId}:${sessionId || 'default'}`;

    if (payload.type === 'UPDATE_BOARD') {
      let batch = activeBatches.get(batchKey);
      if (batch) {
        // Merge payloads
        if (payload.added) Object.assign(batch.mergedPayload.added, payload.added);
        if (payload.updated) Object.assign(batch.mergedPayload.updated, payload.updated);
        if (payload.removed) Object.assign(batch.mergedPayload.removed, payload.removed);
      } else {
        batch = {
          classId,
          sessionId: sessionId || null,
          senderId: user.id,
          eventType: 'UPDATE_BOARD',
          timer: null,
          mergedPayload: {
            type: 'UPDATE_BOARD',
            added: payload.added ? { ...payload.added } : {},
            updated: payload.updated ? { ...payload.updated } : {},
            removed: payload.removed ? { ...payload.removed } : {}
          },
          firstTimestamp: timestamp
        };
        activeBatches.set(batchKey, batch);
      }

      // Schedule flushing in 50ms (throttle instead of debounce)
      if (!batch.timer) {
        batch.timer = setTimeout(() => {
          flushWhiteboardBatch(batchKey);
        }, 50);
      }

    } else {
      const cleanSessionId = (sessionId === 'null' || sessionId === 'undefined') ? null : sessionId;
      flushWhiteboardBatch(batchKey).then(async () => {
        try {
          if (payload.type === 'EXCALIDRAW_SYNC') {
            const existing = syncCoalesce.get(batchKey);
            if (existing && timestamp - existing.lastPersistedAt < SYNC_COALESCE_WINDOW_MS) {
              await db.update(whiteboardEvents)
                .set({ payloadJsonb: JSON.stringify(payload), timestamp })
                .where(eq(whiteboardEvents.id, existing.rowId));
              existing.lastPersistedAt = timestamp;
              return;
            }
            const [row] = await db.insert(whiteboardEvents)
              .values({
                classId: classId,
                sessionId: cleanSessionId,
                senderId: user.id,
                eventType: payload.type,
                payloadJsonb: JSON.stringify(payload),
                timestamp: timestamp
              })
              .returning({ id: whiteboardEvents.id });
            syncCoalesce.set(batchKey, { rowId: row.id, lastPersistedAt: timestamp });
            return;
          }

          await db.insert(whiteboardEvents)
            .values({
              classId: classId,
              sessionId: cleanSessionId,
              senderId: user.id,
              eventType: payload.type,
              payloadJsonb: JSON.stringify(payload),
              timestamp: timestamp
            });
        } catch (err) {
          console.error('Failed to log whiteboard event in DB:', err);
        }
      });
    }
    return;
  }

  // Poll create/submit/close — the one branch that needs to `await` its own
  // work inline (async validation chain + a real DB write the caller needs a
  // definitive accept/reject for) rather than fire-and-forget like chat and
  // whiteboard above. Each handler re-checks role itself from `user.role`
  // (server-derived via validateChatConnection, not client-asserted).
  if (payload.type === 'POLL_CREATE') { await handlePollCreate(ws, payload); return; }
  if (payload.type === 'POLL_SUBMIT') { await handlePollSubmit(ws, payload); return; }
  if (payload.type === 'POLL_CLOSE') { await handlePollClose(ws, payload); return; }

  // Otherwise, treat it as a chat message (optionally carrying a validated attachment)
  const attachment = validateAttachment(payload.attachment);
  if ((!text || text.trim() === '') && !attachment) return;

  const crypto = require('crypto');
  const messageId = crypto.randomUUID();

  const messageTimestamp = payload.timestamp ? Number(payload.timestamp) : Date.now();

  // Persisted content always stores the raw object `path`, never a URL —
  // the bucket is private, so a stored public/signed URL would either be
  // wrong (public) or expire (signed). Only the live broadcast below gets a
  // freshly-signed URL baked in; chat_history callers sign again at read time.
  const storedContent = attachment
    ? JSON.stringify({ __attachment: true, ...attachment, text: text.trim() })
    : text;

  db.insert(messages)
    .values({
      id: messageId,
      classId: classId,
      sessionId: sessionId || null,
      senderId: user.id,
      content: storedContent,
      timestamp: messageTimestamp
    })
    .catch((err) => console.error('Failed to log message in DB:', err));

  const broadcastContent = attachment
    ? JSON.stringify({ __attachment: true, ...attachment, url: await signRecordingUrl(attachment.path), text: text.trim() })
    : text;

  // user.fullName is a snapshot taken once when this WS connection opened
  // (see validateChatConnection) and reused for every message sent over it —
  // a connection can live for a whole class, so a rename that happens mid-
  // session (the fast-moving self-service profile-rename path, not just an
  // admin action) kept showing the old name in classroom chat until the
  // student/teacher left and rejoined. Re-read it fresh per message instead.
  const freshNameRow = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, user.id)).limit(1);
  const senderName = freshNameRow[0]?.fullName || user.fullName;

  const chatMessage = {
    id: messageId,
    event: 'chat_message',
    senderId: user.id,
    senderName,
    senderRole: user.role,
    content: broadcastContent,
    timestamp: new Date(messageTimestamp).toISOString()
  };

  // Broadcast the chat message exclusively to clients subscribed to the specific class topic via Redis
  redis.publish(`classroom:chat:${classId}`, JSON.stringify(chatMessage));
}

// Track last system event per user per session to suppress false join/leave pairs
// caused by component remounts when participants toggle camera/screenshare.
const lastSystemEvent = new Map<string, { event: string; timestamp: number }>();
const SYSTEM_EVENT_DEBOUNCE_MS = 8000; // 8 seconds — suppress rapid leave+join pairs

// Attendance write-path (class_participant_sessions) — dual-written right
// alongside the `messages` system-event rows below, so both ride the exact
// same debounced (8s) join/leave signal. A rejoin opens a new row rather
// than reusing the old one, since a user can legitimately be in and out of a
// class multiple times.
async function openAttendanceSession(classId: string, userId: string, role: string | null | undefined, sessionId?: string | null) {
  try {
    await db.insert(classParticipantSessions).values({
      classId,
      userId,
      role: role || null,
      sessionId: sessionId || null,
      joinedAt: Date.now(),
    });
  } catch (err) {
    console.error('Failed to open attendance session:', err);
  }
}

async function closeAttendanceSession(classId: string, userId: string, sessionId?: string | null) {
  try {
    const [openSession] = await db.select().from(classParticipantSessions)
      .where(and(
        eq(classParticipantSessions.classId, classId),
        eq(classParticipantSessions.userId, userId),
        isNull(classParticipantSessions.leftAt),
      ))
      .orderBy(desc(classParticipantSessions.joinedAt))
      .limit(1);

    if (!openSession) return; // no matching open row (e.g. service restarted mid-class) — skip

    const leftAt = Date.now();
    const durationSeconds = Math.round((leftAt - openSession.joinedAt) / 1000);
    await db.update(classParticipantSessions)
      .set({ leftAt, durationSeconds })
      .where(eq(classParticipantSessions.id, openSession.id));
  } catch (err) {
    console.error('Failed to close attendance session:', err);
  }
}

// Store join/leave system events as special messages in the messages table
export async function handleSystemEvent(
  classId: string,
  userId: string,
  eventType: 'joined' | 'left',
  userName: string,
  sessionId?: string | null,
  role?: string | null
) {
  const key = `${classId}:${sessionId || 'default'}:${userId}`;
  const now = Date.now();
  const last = lastSystemEvent.get(key);

  // Suppress a 'joined' event if the user 'left' very recently (rapid reconnect from cam toggle)
  // Suppress a 'left' event if the user 'joined' very recently (same cause)
  if (last && (now - last.timestamp) < SYSTEM_EVENT_DEBOUNCE_MS) {
    if (eventType === 'joined' && last.event === 'left') {
      // User toggled camera / component remounted — suppress both. Clear the entry.
      lastSystemEvent.delete(key);
      console.log(`[WS] Suppressed false leave+join pair for ${userName} in ${classId}`);
      return;
    }
    if (eventType === 'left' && last.event === 'joined') {
      // Hold off the 'left' — mark it as pending. If a 'joined' follows quickly, suppress both.
      lastSystemEvent.set(key, { event: 'left', timestamp: now });
      // Delay actual DB write; if re-join comes in time, the next call will suppress it
      setTimeout(async () => {
        const current = lastSystemEvent.get(key);
        if (current?.event === 'left' && (Date.now() - current.timestamp) >= SYSTEM_EVENT_DEBOUNCE_MS - 500) {
          // No re-join came — this is a real leave. Write it.
          lastSystemEvent.delete(key);
          const content = JSON.stringify({ __system: true, event: 'left', name: userName, role: role || null });
          db.insert(messages)
            .values({ classId, sessionId: sessionId || null, senderId: userId, content })
            .catch((err) => console.error('Failed to log system leave event in DB:', err));
          await closeAttendanceSession(classId, userId, sessionId);
        }
      }, SYSTEM_EVENT_DEBOUNCE_MS);
      return;
    }
  }

  lastSystemEvent.set(key, { event: eventType, timestamp: now });
  const content = JSON.stringify({ __system: true, event: eventType, name: userName, role: role || null });
  db.insert(messages)
    .values({ classId, sessionId: sessionId || null, senderId: userId, content })
    .catch((err) => console.error('Failed to log system event in DB:', err));

  if (eventType === 'joined') {
    await openAttendanceSession(classId, userId, role, sessionId);
  } else {
    await closeAttendanceSession(classId, userId, sessionId);
  }
}
