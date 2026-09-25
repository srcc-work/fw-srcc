import { db } from '../../shared/db';
import { messages, whiteboardEvents, users, classes, classEnrollments, classRecordings, timetables, batchStudents, polls, pollSubmissions, recordingIncidents, clientDiagnostics } from '../../shared/schema';
import { eq, and, asc, desc, inArray, gte, lte, lt, sql } from 'drizzle-orm';
import { validateChatConnection } from './ws-handler';
import { signRecordingUrls, signRecordingUrl, generateUploadUrl } from '../../shared/storageUrl';
import { computePollLeaderboard } from './poll-grading';
import { verifyToken } from '../../shared/authMiddleware';

// On-demand results for a single poll, for the "Show results" button on the
// chat log entry a poll leaves behind - separate from getRecordingReplay's
// bulk pollsOut (that one's for the recording player and bakes in every
// poll for a whole class at once; this is a live-chat lookup for exactly
// one, keyed by pollId since the chat log entry doesn't know the classId
// ahead of time on the client).
export const getPollResult = async ({ params, headers, set }: any) => {
  const [poll] = await db.select().from(polls).where(eq(polls.id, params.pollId)).limit(1);
  if (!poll) {
    set.status = 404;
    return { success: false, error: 'Poll not found.' };
  }
  let user;
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    user = await validateChatConnection(token, poll.classId);
  } catch (err: any) {
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { success: false, error: err.message };
  }

  const leaderboard = await computePollLeaderboard(poll.id);
  const ownEntry = leaderboard.ranked.find((r) => r.studentId === user.id);

  return {
    success: true,
    poll: {
      id: poll.id,
      questionText: poll.questionText,
      questionType: poll.questionType,
      status: poll.status,
      closesAt: Number(poll.closesAt),
      closedAt: poll.closedAt ? Number(poll.closedAt) : null,
    },
    top10: leaderboard.top10,
    totalSubmissions: leaderboard.totalSubmissions,
    ownRank: ownEntry ? { rank: ownEntry.rank, isCorrect: ownEntry.isCorrect, timeTakenMs: ownEntry.timeTakenMs } : null,
  };
};

export const getClassroomChatHistory = async ({ params, query, headers, set }: any) => {
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    await validateChatConnection(token, params.classId);
  } catch (err: any) {
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { error: err.message };
  }
  const sessionId = query?.sessionId;
  const history = await db
    .select({ 
      id: messages.id, 
      content: messages.content, 
      createdAt: messages.createdAt, 
      timestamp: messages.timestamp, 
      senderId: messages.senderId, 
      senderName: users.fullName, 
      sessionId: messages.sessionId 
    })
    .from(messages).leftJoin(users, eq(messages.senderId, users.id))
    .where(
      sessionId
        ? eq(messages.sessionId, sessionId)
        : eq(messages.classId, params.classId)
    )
    .orderBy(asc(messages.createdAt))
    .limit(200);
  const signedHistory = await Promise.all(history.map(async (m) => {
    try {
      const parsed = JSON.parse(m.content);
      if (parsed && parsed.__attachment && typeof parsed.path === 'string') {
        return { ...m, content: JSON.stringify({ ...parsed, url: await signRecordingUrl(parsed.path) }) };
      }
    } catch {}
    return m;
  }));
  return { messages: signedHistory };
};

// Allowlist enforced both here (mint time) and again in ws-handler.ts's
// validateAttachment (send time) - a client could skip straight to a
// hand-crafted WS payload, so send time can't just trust that mint happened.
const ATTACHMENT_EXTENSIONS: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export const generateChatAttachmentUploadUrl = async ({ params, body, headers, set }: any) => {
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    const user = await validateChatConnection(token, params.classId);
    if (user.role !== 'TEACHER' && user.role !== 'STUDENT') {
      set.status = 403;
      return { success: false, error: 'Forbidden: only the teacher or an enrolled student can share attachments.' };
    }
  } catch (err: any) {
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { success: false, error: err.message };
  }

  const fileName: string = body?.fileName || '';
  const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  const expectedMime = ATTACHMENT_EXTENSIONS[ext];
  if (!expectedMime) {
    set.status = 400;
    return { success: false, error: 'Unsupported file type. Allowed: PDF, DOC/DOCX, PNG, JPG, WEBP, GIF.' };
  }
  if (body?.fileType && body.fileType !== expectedMime) {
    set.status = 400;
    return { success: false, error: 'File type does not match its extension.' };
  }

  // Strip anything but a safe basename before it becomes part of the storage
  // path - fileName otherwise rides client input straight into object storage.
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-150);
  const result = await generateUploadUrl(safeName, 'chat-attachments');
  if (!result) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL.' };
  }
  return { success: true, uploadUrl: result.signedUrl, path: result.path };
};

export const getWhiteboardHistory = async ({ params, query, headers, set }: any) => {
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    await validateChatConnection(token, params.classId);
  } catch (err: any) {
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { error: err.message };
  }
  const sessionId = query?.sessionId;
  // Same reasoning as getRecordingReplay below: only EXCALIDRAW_SYNC/
  // TOGGLE_BOARD are ever sent, a late joiner only needs the last of each,
  // and fetching DESC-then-reverse guarantees the true latest state is
  // included even if a class runs long enough to approach the cap.
  const fetchEvents = (bySessionId: boolean) => db
    .select()
    .from(whiteboardEvents)
    .where(
      and(
        bySessionId
          ? eq(whiteboardEvents.sessionId, sessionId)
          : eq(whiteboardEvents.classId, params.classId),
        inArray(whiteboardEvents.eventType, ['EXCALIDRAW_SYNC', 'EXCALIDRAW_DIFF', 'UPDATE_BOARD', 'TOGGLE_BOARD', 'VIEW_MODE'])
      )
    )
    .orderBy(desc(whiteboardEvents.timestamp))
    .limit(2000);

  let eventsDesc = await fetchEvents(!!sessionId);
  // A teacher's LiveKit room sid can change across a disconnect/reconnect
  // (e.g. the room briefly emptied and LiveKit recreated it) even though the
  // class itself never ended - the current sessionId then has zero events
  // even though the class's whiteboard clearly has content. Fall back to the
  // class's full history (still true-latest-first via the same desc+reverse)
  // rather than showing a blank board the teacher never actually cleared.
  if (sessionId && eventsDesc.length === 0) {
    eventsDesc = await fetchEvents(false);
  }
  return { events: eventsDesc.reverse() };
};

// Mints an S3 pre-signed PUT for a pasted/dropped whiteboard image, so the
// binary never has to ride through Postgres as base64 (see the schema
// comment on EXCALIDRAW_SYNC/DIFF persistence in ws-handler.ts -- the same
// "one prod class reached ~1.4GB" concern that drove keyframe/diff batching
// applies just as hard to a handful of pasted images, since each is easily
// hundreds of KB of base64 per copy stored). Any authenticated classroom
// participant may request one -- same trust level as sending a chat message
// or drawing a stroke, no extra role check needed.
export const getWhiteboardImageUploadUrl = async ({ params, query, body, headers, set }: any) => {
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    await validateChatConnection(token, params.classId);
  } catch (err: any) {
    const isFeeBlock = err.message.includes('Forbidden: Fee block -');
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { success: false, error: err.message.replace('Forbidden: Fee block - ', ''), feeBlocked: isFeeBlock };
  }
  const fileName = body?.fileName || `image-${Date.now()}`;
  const result = await generateUploadUrl(fileName, `whiteboard-images/${params.classId}`);
  if (!result) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL.' };
  }
  return { success: true, signedUrl: result.signedUrl, path: result.path };
};

// Batch-signs stored whiteboard-image paths back into short-lived, CloudFront-
// fronted read URLs (signRecordingUrl already prefers CloudFront over a
// direct S3 presign whenever CLOUDFRONT_* is configured -- same helper every
// other private asset in this codebase reads through, see storageUrl.ts).
// Called client-side only when hydrating a `__s3Path`-only file entry loaded
// from history/replay -- a file already carrying a live dataURL (peer-to-
// peer sync, or one already hydrated once this session) never needs this.
export const signWhiteboardImagePaths = async ({ params, body, headers, set }: any) => {
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    await validateChatConnection(token, params.classId);
  } catch (err: any) {
    const isFeeBlock = err.message.includes('Forbidden: Fee block -');
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { success: false, error: err.message.replace('Forbidden: Fee block - ', ''), feeBlocked: isFeeBlock };
  }
  const paths: string[] = Array.isArray(body?.paths) ? body.paths.slice(0, 50) : [];
  const entries = await Promise.all(paths.map(async (p) => [p, await signRecordingUrl(p)] as const));
  return { success: true, urls: Object.fromEntries(entries) };
};

export const getWhiteboardSessions = async ({ params, headers, set }: any) => {
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    await validateChatConnection(token, params.classId);
  } catch (err: any) {
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { error: err.message };
  }
  const wbEvents = await db
    .select({ sessionId: whiteboardEvents.sessionId, timestamp: whiteboardEvents.timestamp })
    .from(whiteboardEvents)
    .where(eq(whiteboardEvents.classId, params.classId));
  const msgEvents = await db
    .select({ sessionId: messages.sessionId, createdAt: messages.createdAt })
    .from(messages)
    .where(eq(messages.classId, params.classId));

  // Track each session's most recent activity so we can surface the latest session
  // first - a class can have more than one session (rejoins, retries), and the
  // frontend replayer defaults to sessions[0], so an arbitrary/unordered pick could
  // easily land on a stale or near-empty earlier session instead of the real one.
  const lastActivity = new Map<string, number>();
  for (const e of wbEvents) {
    if (!e.sessionId) continue;
    lastActivity.set(e.sessionId, Math.max(lastActivity.get(e.sessionId) || 0, e.timestamp));
  }
  for (const m of msgEvents) {
    if (!m.sessionId) continue;
    const ts = new Date(m.createdAt).getTime();
    lastActivity.set(m.sessionId, Math.max(lastActivity.get(m.sessionId) || 0, ts));
  }

  const sessionIds = Array.from(lastActivity.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([sessionId]) => sessionId);

  return { success: true, sessions: sessionIds };
};

// Resolves which media kind a class_recordings row is (camera/microphone/screen/
// screen_audio, or PARTICIPANT/COMPOSITE for legacy composite-egress rows). Prefers
// the `trackType` column (populated directly by the webhook since the per-track
// egress migration); falls back to regex-parsing `identity`/`url` for rows written
// before that column existed.
function normalizeTrackType(trackType?: string | null, identity?: string | null, type?: string | null, url?: string | null): string {
  if (trackType) return trackType;
  if (identity) {
    const ident = identity.toLowerCase();
    if (ident.includes('_[screen_audio]')) return 'screen_audio';
    if (ident.includes('_[screen]') || ident.includes('_[screen_share]')) return 'screen';
    if (ident.includes('_[camera]')) return 'camera';
    if (ident.includes('_[microphone]') || ident.includes('_[mic]')) return 'microphone';
  }
  const urlMatch = (url || '').match(/-(camera|screen|microphone|screen_audio|screen_share)-\d+\.(webm|ogg|mp4)/i);
  if (urlMatch?.[1]) {
    const tag = urlMatch[1].toLowerCase();
    return tag === 'screen_share' ? 'screen' : tag;
  }
  if (type) return type;
  return 'PARTICIPANT';
}

// For late-joiners/reconnects: the currently-OPEN poll (if any), sans
// correctAnswer, plus whether the caller (if a student) already submitted -
// so a reconnecting student sees "already answered" instead of the attempt
// form. A fresh join otherwise only sees polls via the live POLL_CREATED
// broadcast, which a late-joiner would have missed.
export const getCurrentPoll = async ({ params, headers, set }: any) => {
  let user;
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    user = await validateChatConnection(token, params.classId);
  } catch (err: any) {
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { success: false, error: err.message };
  }

  const [current] = await db.select().from(polls)
    .where(and(eq(polls.classId, params.classId), eq(polls.status, 'OPEN'))).limit(1);
  if (!current) return { success: true, poll: null };

  let alreadySubmitted = false;
  if (user.role === 'STUDENT') {
    const existing = await db.select({ id: pollSubmissions.id }).from(pollSubmissions)
      .where(and(eq(pollSubmissions.pollId, current.id), eq(pollSubmissions.studentId, user.id))).limit(1);
    alreadySubmitted = existing.length > 0;
  }

  return {
    success: true,
    poll: {
      id: current.id,
      questionText: current.questionText,
      questionType: current.questionType,
      options: current.optionsJsonb ? JSON.parse(current.optionsJsonb) : null,
      durationSeconds: current.durationSeconds,
      startedAt: current.startedAt,
      closesAt: current.closesAt,
    },
    alreadySubmitted,
  };
};

// One-shot endpoint for the recording replayer: everything it needs (class info,
// participants, video tracks, whiteboard events across ALL sessions, chat messages
// across all sessions, and the computed session-start/total-duration) assembled and
// merged server-side, so the frontend does a single fetch and no client-side
// cross-session merge math - replaces what used to be 4-5 separate round trips
// (student/classes, classes/:id/participants, recordings/session/:id,
// whiteboard/history, chat/history) plus a client-side min/max timestamp computation.
export const getRecordingReplay = async ({ params, headers, set }: any) => {
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    await validateChatConnection(token, params.classId);
  } catch (err: any) {
    const isFeeBlock = err.message.includes('Forbidden: Fee block -');
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { success: false, error: err.message.replace('Forbidden: Fee block - ', ''), feeBlocked: isFeeBlock };
  }

  const classId = params.classId;

  const classRows = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
  if (classRows.length === 0) {
    set.status = 404;
    return { success: false, error: `Class "${classId}" does not exist.` };
  }
  const targetClass = classRows[0];

  // Students end up on a class two different ways depending on how it was created:
  // directly enrolled (classEnrollments) or as part of the class's batch
  // (batchStudents, linked via timetables.classId -> timetables.batchId) - the same
  // resolution studentJoinRoom uses to decide who's allowed to join. Most real
  // classes are batch-linked, so missing this meant enrolled students almost never
  // showed up as participants (or had their recordings matched) in the replayer.
  const enrollmentRows = await db
    .select({ id: users.id, fullName: users.fullName })
    .from(classEnrollments)
    .innerJoin(users, eq(classEnrollments.studentId, users.id))
    .where(eq(classEnrollments.classId, classId));

  const timetableRow = await db.select({ batchId: timetables.batchId })
    .from(timetables).where(eq(timetables.classId, classId)).limit(1);
  const batchStudentRows = timetableRow[0]?.batchId
    ? await db.select({ id: users.id, fullName: users.fullName })
        .from(batchStudents)
        .innerJoin(users, eq(batchStudents.studentId, users.id))
        .where(eq(batchStudents.batchId, timetableRow[0].batchId))
    : [];

  const participantMap = new Map<string, { id: string; fullName: string }>();
  for (const p of [...enrollmentRows, ...batchStudentRows]) participantMap.set(p.id, p);
  const participants = Array.from(participantMap.values()).map((p) => ({ ...p, role: 'STUDENT' }));

  // A client-mode row with endedAt still null means /api/client-recording/complete
  // never ran (teacher's tab crashed mid-upload, or the recorder never
  // finished) - the S3 object doesn't exist at all yet (CompleteMultipartUpload
  // was never called), so this is NOT a playable track. Left in, the replay's
  // pickActive treats a null-endedAt row as open-ended (no known duration) and
  // happily "activates" it for the rest of the timeline, rendering a broken/404
  // video tile instead of ever reaching the isRecordingLost placeholder branch
  // below. Excluded here so a lost track properly falls through to
  // `entry.track === null` and the lostRecordings placeholder handles it.
  const allVideoRows = await db.select().from(classRecordings).where(eq(classRecordings.classId, classId));
  const videoRecordingRows = allVideoRows.filter((r) => !(r.source === 'client' && !r.endedAt));
  const signedVideoRows = await signRecordingUrls(videoRecordingRows);
  const videoRecordings = signedVideoRows.map((r) => ({
    id: r.id,
    identity: r.identity,
    type: normalizeTrackType(r.trackType, r.identity, r.type, r.url),
    url: r.url,
    // actualStartedAt (the real egress-start instant, frame 0's true timestamp) is
    // what playback sync must use - startedAt (track_published/queue time) can be
    // well earlier if the track sat queued for a free egress slot, which is exactly
    // what made replayed tracks appear to start at seemingly random offsets. Fall
    // back to startedAt for rows recorded before this column existed.
    startedAt: r.actualStartedAt ? Number(r.actualStartedAt) : (r.startedAt ? Number(r.startedAt) : null),
    endedAt: r.endedAt ? Number(r.endedAt) : null,
    // Per-segment audio stats (avgRms/silenceRatioPct), client-mode mic tracks
    // only -- see recording-service's /api/client-recording/complete. Null
    // for video tracks, egress-mode rows, and rows recorded before this
    // existed.
    audioStats: (() => {
      if (!r.metadata) return null;
      try { return JSON.parse(r.metadata).audioStats ?? null; } catch { return null; }
    })(),
  }));

  // Whiteboard content itself is NOT fetched here anymore - a single heavily-
  // drawn class's checkpoint history could reach into the GB range (each
  // EXCALIDRAW_SYNC carries the teacher's full scene, not a diff), and
  // loading that whole in one request OOM-crashed the entire EC2 box, not
  // just this process (see incident notes / thin-whiteboard cleanup,
  // 2026-08-22). The replay player now fetches whiteboard history windowed,
  // via getWhiteboardReplayWindow below, buffered like video rather than
  // pulled in one shot. Only the min/max timestamps survive here, as a cheap
  // fallback signal for sessionStart/totalDuration below when a class has no
  // classes.recordingStartedAt or recorded tracks at all - a plain aggregate,
  // never touches payload_jsonb.
  const [wbRange] = await db
    .select({ minTs: sql<number>`min(${whiteboardEvents.timestamp})`, maxTs: sql<number>`max(${whiteboardEvents.timestamp})` })
    .from(whiteboardEvents)
    .where(and(eq(whiteboardEvents.classId, classId), inArray(whiteboardEvents.eventType, ['EXCALIDRAW_SYNC', 'EXCALIDRAW_DIFF', 'UPDATE_BOARD', 'TOGGLE_BOARD'])));
  const whiteboardTimestampRange = wbRange?.minTs != null
    ? { min: Number(wbRange.minTs), max: Number(wbRange.maxTs) }
    : null;

  const msgRows = await db
    .select({
      id: messages.id,
      content: messages.content,
      createdAt: messages.createdAt,
      timestamp: messages.timestamp,
      senderId: messages.senderId,
      senderName: users.fullName,
    })
    .from(messages)
    .leftJoin(users, eq(messages.senderId, users.id))
    .where(eq(messages.classId, classId))
    .orderBy(asc(messages.createdAt))
    .limit(1000);
  // Attachment content stores just the object `path` (private bucket) - sign
  // a fresh URL into it for this viewing session, same as recording URLs
  // below (signRecordingUrls) and the live classroom chat (ws-controllers.ts).
  const chatMessages = await Promise.all(msgRows.map(async (m) => {
    let content = m.content;
    try {
      const parsed = JSON.parse(m.content);
      if (parsed && parsed.__attachment && typeof parsed.path === 'string') {
        content = JSON.stringify({ ...parsed, url: await signRecordingUrl(parsed.path) });
      }
    } catch {}
    return {
      ...m,
      content,
      senderRole: m.senderId === targetClass.teacherId ? 'TEACHER' : 'STUDENT',
      timestamp: m.timestamp ? Number(m.timestamp) : new Date(m.createdAt).getTime(),
    };
  }));

  // Join/leave system events are stored as regular `messages` rows (see
  // handleSystemEvent in ws-handler.ts) so they already ride along in chatMessages
  // above - pull them out separately here too so the replayer can show a
  // participant's placeholder tile for exactly the window they were actually in the
  // room, even when Build-plan egress-slot exhaustion meant none of their tracks
  // ever got recorded (see qa-findings.md). Without this, a participant with zero
  // recorded tracks is invisible in the replay for their entire time in the class.
  const presenceEvents: { userId: string; name: string; role: string | null; event: 'joined' | 'left'; timestamp: number }[] = [];
  for (const m of chatMessages) {
    try {
      const trimmed = m.content.trim();
      if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) continue;
      const parsed = JSON.parse(trimmed);
      if (parsed.__system && (parsed.event === 'joined' || parsed.event === 'left') && m.senderId) {
        presenceEvents.push({ userId: m.senderId, name: parsed.name || m.senderName || 'User', role: parsed.role || null, event: parsed.event, timestamp: m.timestamp });
      }
    } catch {}
  }
  presenceEvents.sort((a, b) => a.timestamp - b.timestamp);

  // All polls for this class, each with its full leaderboard baked in - the
  // replayer needs no separate leaderboard-computation path, it just shows
  // whichever poll's [startedAt, closedAt] window contains the current
  // scrub position, frozen exactly as it happened.
  const pollRows = await db.select().from(polls)
    .where(eq(polls.classId, classId)).orderBy(asc(polls.startedAt));
  const pollsOut = await Promise.all(pollRows.map(async (p) => {
    const leaderboard = await computePollLeaderboard(p.id);
    return {
      id: p.id,
      questionText: p.questionText,
      questionType: p.questionType,
      options: p.optionsJsonb ? JSON.parse(p.optionsJsonb) : null,
      correctAnswer: p.correctAnswer,
      durationSeconds: p.durationSeconds,
      startedAt: Number(p.startedAt),
      closesAt: Number(p.closesAt),
      closedAt: p.closedAt ? Number(p.closedAt) : null,
      top10: leaderboard.top10,
      totalSubmissions: leaderboard.totalSubmissions,
    };
  }));

  // Admin observers never publish a track and aren't "enrolled" in any
  // sense the queries above cover - the only record of them ever being here is
  // this same presence log. Surface each distinct one as a participant (with no
  // recordings) purely so the replay's existing isPresentAt placeholder-tile
  // mechanism picks them up too, matching the live classroom's observer view.
  for (const e of presenceEvents) {
    if (e.role === 'ADMIN' && !participantMap.has(e.userId) && !participants.some((p) => p.id === e.userId)) {
      participants.push({ id: e.userId, fullName: e.name, role: e.role } as any);
    }
  }

  // Compute the replay timeline anchor + length server-side (was previously done
  // client-side after fetching everything separately).
  let sessionStart: number | null = targetClass.recordingStartedAt ? Number(targetClass.recordingStartedAt) : null;
  // Only the min/max whiteboard timestamps ever mattered here (Math.min/
  // Math.max below), never the full set - whiteboardTimestampRange's
  // aggregate query covers that without fetching every row's payload.
  const eventTimestamps = [
    ...(whiteboardTimestampRange ? [whiteboardTimestampRange.min, whiteboardTimestampRange.max] : []),
    ...chatMessages.map((m) => m.timestamp),
  ];

  if (sessionStart === null && eventTimestamps.length > 0) {
    sessionStart = Math.min(...eventTimestamps);
  }

  // The actual recorded video/audio tracks are the real content being played
  // back - a chat message sent well after the last stroke (or a late system
  // "left" event, e.g. a delayed disconnect webhook) can carry a timestamp
  // well past when the recording actually stopped, which previously inflated
  // totalDuration far beyond the real class length purely from trailing
  // chat/whiteboard noise. When there are recorded tracks, anchor the length
  // to their own end times instead; only fall back to whiteboard/chat
  // timestamps for a session with no recordings at all (so a chat-only
  // session isn't zero-length).
  //
  // EXCEPT presence "joined"/"left" events specifically -- unlike an
  // arbitrary chat message, they're structural session boundaries, not
  // content noise. This matters concretely for a client-mode
  // CLIENT_RECORDING_LOST crash: the crashed participant's own track(s)
  // never get an endedAt at all (excluded by the `!== null` filter below),
  // so if every OTHER track happened to end earlier, totalDuration
  // undershot to a value that never even reached the crashed participant's
  // real presence window -- the replay's own slider couldn't scrub far
  // enough to reach the point where isPresentAt() would be true, so the
  // "Recording lost" placeholder (which depends on isPresentAt) was
  // unreachable even after fixing the frontend's pickActive to stop
  // treating the broken track as "active forever". Confirmed via a real
  // crash test: sessionStart+15.4s (last real track's endedAt) vs. the
  // crashed teacher's own presence "left" event at sessionStart+70.7s.
  const presenceTimestamps = presenceEvents.map((e) => e.timestamp);
  const trackEndTimestamps = videoRecordings.map((r) => r.endedAt).filter((t): t is number => t !== null);
  let totalDuration = 0;
  if (sessionStart !== null) {
    const candidates = [...trackEndTimestamps, ...presenceTimestamps];
    const maxTime = candidates.length > 0
      ? Math.max(sessionStart, ...candidates)
      : (eventTimestamps.length > 0 ? Math.max(sessionStart, ...eventTimestamps) : sessionStart);
    totalDuration = maxTime > sessionStart ? (maxTime - sessionStart) / 1000 : 0;
  }

  // A participant present in the room whose track never actually got saved -
  // client-mode (teacher's tab crashed mid-upload / a track never claimed a
  // slot before class ended, CLIENT_RECORDING_LOST) OR livekit-mode (egress
  // failed to ever start for that track - quota exceeded, a fatal LiveKit
  // error - RECORDING_FAILED/EGRESS_TIMEOUT, logged by startTrackEgressFromJob's
  // catch block in recording-service/src/index.ts). Both leave a
  // recordingIncidents row but no playable classRecordings file. Unresolved
  // only - stays visible until a real fix, never auto-clears. `identity` here
  // is the bare participantIdentity (`${userId}-teacher`/`-student`), not the
  // composite `${identity}_[${trackType}]` form videoRecordings uses.
  const LOST_RECORDING_INCIDENT_TYPES = ['CLIENT_RECORDING_LOST', 'RECORDING_FAILED', 'EGRESS_TIMEOUT'];
  let lostRecordings: { identity: string; trackType: string | null }[] = [];
  {
    const incidentRows = await db.select({ participantIdentity: recordingIncidents.participantIdentity, metadata: recordingIncidents.metadata })
      .from(recordingIncidents)
      .where(and(
        eq(recordingIncidents.classId, classId),
        inArray(recordingIncidents.incidentType, LOST_RECORDING_INCIDENT_TYPES),
        eq(recordingIncidents.resolved, false),
      ));
    lostRecordings = incidentRows.map((i) => {
      let trackType: string | null = null;
      try { trackType = JSON.parse(i.metadata || '{}').trackType ?? null; } catch {}
      return { identity: i.participantIdentity, trackType };
    });
  }

  return {
    success: true,
    classInfo: {
      id: targetClass.id,
      title: targetClass.title,
      teacherId: targetClass.teacherId,
      teacherName: targetClass.teacherName,
      batchId: targetClass.batchId,
      scheduledFor: targetClass.scheduledFor,
      duration: targetClass.duration,
      recordingStartedAt: targetClass.recordingStartedAt ? Number(targetClass.recordingStartedAt) : null,
      endedAt: targetClass.endedAt,
      recordingUrl: targetClass.recordingUrl,
      whiteboardMode: targetClass.whiteboardMode,
    },
    participants,
    videoRecordings,
    chatMessages,
    presenceEvents,
    polls: pollsOut,
    sessionStart,
    totalDuration,
    lostRecordings,
  };
};

// Windowed whiteboard fetch for the recording REPLAY player - distinct from
// getWhiteboardHistory above (that one's the live-classroom late-joiner
// catch-up fetch: capped at 2000 rows, no time range, keyed by sessionId).
// This serves one [fromMs, toMs] slice of a class's history so the replay
// player can buffer whiteboard data the way it already buffers video,
// instead of getRecordingReplay pulling a class's ENTIRE whiteboard history
// in one response - confirmed to have OOM-crashed the whole EC2 box on a
// single heavily-drawn class (each EXCALIDRAW_SYNC used to be a full-scene
// snapshot with no diffing at all, so a long actively-drawn class's history
// could reach into the GB range).
//
// TeacherClassroom.tsx's persistence channel now writes a full-scene
// EXCALIDRAW_SYNC keyframe periodically (RELAY_KEYFRAME_INTERVAL_MS, 90s) and
// an EXCALIDRAW_DIFF (changed elements only) otherwise - reconstructing any
// point in time means "nearest keyframe at or before that point, then every
// diff since," not just "the last full sync." So this always walks back to
// find that anchor keyframe first, then fetches everything from there through
// toMs - bounded to at most ~90s+windowSize worth of (small, diffed) rows
// regardless of how far into a long class the window sits.
export const getWhiteboardReplayWindow = async ({ params, query, headers, set }: any) => {
  try {
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace('Bearer ', '');
    await validateChatConnection(token, params.classId);
  } catch (err: any) {
    const isFeeBlock = err.message.includes('Forbidden: Fee block -');
    set.status = err.message.includes('Forbidden') ? 403 : 401;
    return { success: false, error: err.message.replace('Forbidden: Fee block - ', ''), feeBlocked: isFeeBlock };
  }

  const classId = params.classId;
  const fromMs = Number(query?.fromMs ?? 0);
  const toMs = Number(query?.toMs ?? fromMs + 120_000);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) {
    set.status = 400;
    return { success: false, error: 'fromMs/toMs must be valid numbers, with toMs > fromMs.' };
  }

  const [keyframeRow] = await db.select().from(whiteboardEvents)
    .where(and(
      eq(whiteboardEvents.classId, classId),
      // EXCALIDRAW_SYNC is the true full-scene keyframe, but it only ever
      // fires on the rare explicit resync (ws-handler.ts's periodic
      // RELAY_KEYFRAME_INTERVAL_MS or a late-joiner catch-up) -- virtually
      // all real drawing persists as UPDATE_BOARD via the batched-flush path
      // (ws-handler.ts's flushWhiteboardBatch), which this anchor lookup was
      // missing entirely, so almost every window had no usable anchor and
      // came back empty. UPDATE_BOARD is a diff, not a full scene, but it's
      // still a valid anchor point for "state as of this timestamp" the same
      // way the live client already treats it.
      inArray(whiteboardEvents.eventType, ['EXCALIDRAW_SYNC', 'UPDATE_BOARD']),
      lte(whiteboardEvents.timestamp, fromMs),
    ))
    .orderBy(desc(whiteboardEvents.timestamp))
    .limit(1);
  // No keyframe before fromMs at all -- only happens for a window at/near the
  // very start of a class, before the teacher's first onChange tick has fired.
  // Fall back to "from the beginning" rather than skipping the anchor.
  const anchorMs = keyframeRow ? Number(keyframeRow.timestamp) : 0;

  const sceneEvents = await db
    .select()
    .from(whiteboardEvents)
    .where(and(
      eq(whiteboardEvents.classId, classId),
      inArray(whiteboardEvents.eventType, ['EXCALIDRAW_SYNC', 'EXCALIDRAW_DIFF', 'UPDATE_BOARD']),
      gte(whiteboardEvents.timestamp, anchorMs),
      lte(whiteboardEvents.timestamp, toMs),
    ))
    .orderBy(asc(whiteboardEvents.timestamp));

  const [toggleSeed] = await db.select().from(whiteboardEvents)
    .where(and(
      eq(whiteboardEvents.classId, classId),
      eq(whiteboardEvents.eventType, 'TOGGLE_BOARD'),
      lt(whiteboardEvents.timestamp, fromMs),
    ))
    .orderBy(desc(whiteboardEvents.timestamp))
    .limit(1);
  const toggleInWindow = await db.select().from(whiteboardEvents)
    .where(and(
      eq(whiteboardEvents.classId, classId),
      eq(whiteboardEvents.eventType, 'TOGGLE_BOARD'),
      gte(whiteboardEvents.timestamp, fromMs),
      lte(whiteboardEvents.timestamp, toMs),
    ))
    .orderBy(asc(whiteboardEvents.timestamp));

  const events = [...(toggleSeed ? [toggleSeed] : []), ...sceneEvents, ...toggleInWindow]
    .sort((a, b) => a.timestamp - b.timestamp)
    .map((e) => ({ ...e, timestamp: Number(e.timestamp) }));

  return { success: true, events, fromMs, toMs, anchorMs };
};

// Batched client-side diagnostic report - video/audio track loss, LiveKit
// room reconnects, the classroom WS relay dropping, uncaught JS errors, etc.
// Any authenticated user can report (teacher/student/admin observer
// all have real classroom sessions worth diagnosing); a batch, not one row
// per event, since a single reconnect storm can generate several events at
// once and this shouldn't be N round trips during exactly the network
// trouble it's reporting.
export const reportClientDiagnostics = async ({ body, headers, set }: any) => {
  let user;
  try {
    user = await verifyToken(headers['authorization']);
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message };
  }

  const events = Array.isArray(body?.events) ? body.events : [];
  if (events.length === 0) return { success: true, inserted: 0 };

  // Defensive cap - a client stuck in an error loop shouldn't be able to
  // write unbounded rows in a single request.
  const rows = events
    .slice(0, 50)
    .filter((e: any) => e && typeof e.eventType === 'string' && typeof e.clientTimestamp === 'number')
    .map((e: any) => ({
      classId: e.classId || null,
      userId: user.id,
      participantIdentity: e.participantIdentity ? String(e.participantIdentity).slice(0, 128) : null,
      eventType: String(e.eventType).slice(0, 64),
      severity: ['info', 'warning', 'error'].includes(e.severity) ? e.severity : 'info',
      message: e.message ? String(e.message).slice(0, 2000) : null,
      metadata: e.metadata !== undefined ? JSON.stringify(e.metadata).slice(0, 8000) : null,
      clientTimestamp: e.clientTimestamp,
    }));

  // These used to also get mirrored into the `messages` table as fake
  // "__system" chat entries -- connection-quality/mute/reconnect noise has
  // no business showing up as a chat bubble (live or in a recording's chat
  // tab), it belongs as a live per-participant indicator on their track
  // tile instead (see TeacherClassroom.tsx's participant-quality state,
  // fed straight off the same RoomEvent listeners that call
  // reportDiagnostic below -- no round-trip through this endpoint needed
  // for the live view). client_diagnostics is still the single source of
  // truth for all of it, including for a future replay-timeline overlay.
  if (rows.length > 0) {
    await db.insert(clientDiagnostics).values(rows);
  }
  return { success: true, inserted: rows.length };
};

// Admin-only read: the full diagnostic timeline for one class, for actually
// answering "what happened" instead of reconstructing it from CloudWatch and
// LiveKit webhooks after the fact.
export const getClassDiagnostics = async ({ params, headers, set }: any) => {
  let user;
  try {
    user = await verifyToken(headers['authorization']);
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message };
  }
  // Admin sees any class; a teacher may only see diagnostics for their OWN
  // class -- this used to be admin-only, which meant the recordings replay
  // page (host frontend, viewed by the class's own teacher) could never
  // actually call this to explain a missing/broken track to the person who
  // most needs to know why, even though the endpoint has existed all along.
  if (!user.roles.includes('ADMIN')) {
    if (!user.roles.includes('TEACHER')) {
      set.status = 403;
      return { success: false, error: 'Forbidden.' };
    }
    const owned = await db.select({ id: classes.id }).from(classes)
      .where(and(eq(classes.id, params.classId), eq(classes.teacherId, user.id))).limit(1);
    if (owned.length === 0) {
      set.status = 403;
      return { success: false, error: 'Forbidden: not your class.' };
    }
  }

  const rows = await db.select({
    id: clientDiagnostics.id,
    userId: clientDiagnostics.userId,
    participantIdentity: clientDiagnostics.participantIdentity,
    eventType: clientDiagnostics.eventType,
    severity: clientDiagnostics.severity,
    message: clientDiagnostics.message,
    metadata: clientDiagnostics.metadata,
    clientTimestamp: clientDiagnostics.clientTimestamp,
  })
    .from(clientDiagnostics)
    .where(eq(clientDiagnostics.classId, params.classId))
    .orderBy(asc(clientDiagnostics.clientTimestamp));

  return {
    success: true,
    events: rows.map((r) => ({
      ...r,
      clientTimestamp: Number(r.clientTimestamp),
      metadata: r.metadata ? JSON.parse(r.metadata) : null,
    })),
  };
};
