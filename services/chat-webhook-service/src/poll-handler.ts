import { db } from '../../shared/db';
import { polls, pollSubmissions, classes, timetables, batchStudents, classEnrollments, parentStudentLink, messages } from '../../shared/schema';
import { eq, and, gt, lt } from 'drizzle-orm';
import { redis } from '../../shared/redis';
import { fetchRecordingService } from '../../shared/liveKitServiceClient';
import { gradeObjective, gradeSubjective, computePollLeaderboard } from './poll-grading';

// In-process timer per open poll — mirrors this codebase's existing "no job
// queue, just setTimeout" pattern (recording-service's own intervals,
// ws-handler.ts's own whiteboard-batch timers). Cleared on manual close.
const pollTimers = new Map<string, ReturnType<typeof setTimeout>>();

const RECONCILE_INTERVAL_MS = 15000;

function pollChannel(classId: string, userId: string) {
  return `classroom:poll:${classId}:${userId}`;
}

async function isStudentEnrolled(classId: string, studentId: string): Promise<boolean> {
  // Same batch-then-direct-enrollment shape used everywhere else in this
  // codebase (scheduling-service's studentJoinRoom, ws-handler.ts's own
  // PARENT-branch check) — most real classes are batch-linked, not direct
  // classEnrollments rows.
  const tRecords = await db.select({ batchId: timetables.batchId }).from(timetables).where(eq(timetables.classId, classId)).limit(1);
  if (tRecords.length > 0 && tRecords[0].batchId) {
    const rows = await db.select().from(batchStudents)
      .where(and(eq(batchStudents.batchId, tRecords[0].batchId), eq(batchStudents.studentId, studentId))).limit(1);
    if (rows.length > 0) return true;
  }
  const rows = await db.select().from(classEnrollments)
    .where(and(eq(classEnrollments.classId, classId), eq(classEnrollments.studentId, studentId))).limit(1);
  return rows.length > 0;
}

async function isStudentPresent(classId: string, studentId: string): Promise<boolean> {
  try {
    const res = await fetchRecordingService('/api/room-presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: classId, identity: `${studentId}-student` }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return !!data.present;
  } catch {
    return false;
  }
}

function send(ws: any, payload: unknown) {
  try { ws.send(JSON.stringify(payload)); } catch {}
}

export async function handlePollCreate(ws: any, payload: any) {
  const { user, classId, sessionId } = ws.data as any;
  if (user.role !== 'TEACHER') return;

  const { questionText, questionType, options, correctAnswer, durationSeconds } = payload;
  if (!questionText || !questionType || !correctAnswer || !durationSeconds) {
    return send(ws, { type: 'POLL_ERROR', error: 'Missing required poll fields.' });
  }

  const existing = await db.select({ id: polls.id }).from(polls)
    .where(and(eq(polls.classId, classId), eq(polls.status, 'OPEN'))).limit(1);
  if (existing.length > 0) {
    return send(ws, { type: 'POLL_ERROR', error: 'A poll is already open for this class.' });
  }

  const startedAt = Date.now();
  const closesAt = startedAt + Number(durationSeconds) * 1000;

  const [poll] = await db.insert(polls).values({
    classId,
    sessionId: sessionId || null,
    createdByTeacherId: user.id,
    questionText,
    questionType,
    optionsJsonb: questionType === 'OBJECTIVE' && Array.isArray(options) ? JSON.stringify(options) : null,
    correctAnswer,
    durationSeconds: Number(durationSeconds),
    startedAt,
    closesAt,
  }).returning();

  redis.publish(`classroom:chat:${classId}`, JSON.stringify({
    event: 'POLL_CREATED',
    poll: {
      id: poll.id,
      questionText: poll.questionText,
      questionType: poll.questionType,
      options: poll.optionsJsonb ? JSON.parse(poll.optionsJsonb) : null,
      durationSeconds: poll.durationSeconds,
      startedAt: poll.startedAt,
      closesAt: poll.closesAt,
    },
  }));

  // A log entry in the chat timeline itself ("A poll happened here"), not
  // just the ephemeral attempt modal — persisted as a `__system` message
  // (same convention as join/leave in handleSystemEvent) so it survives a
  // refresh/late-join via chat_history, and broadcast live the same way a
  // real chat message is so everyone currently connected sees it show up
  // immediately, with a "Show results" button wired to GET /polls/:id/result.
  const pollLogContent = JSON.stringify({ __system: true, event: 'poll', pollId: poll.id, questionText: poll.questionText });
  db.insert(messages)
    .values({ classId, sessionId: sessionId || null, senderId: user.id, content: pollLogContent })
    .returning({ id: messages.id })
    .then(([row]: any) => {
      redis.publish(`classroom:chat:${classId}`, JSON.stringify({
        event: 'chat_message',
        id: row?.id,
        senderId: user.id,
        senderName: 'System',
        senderRole: 'SYSTEM',
        content: pollLogContent,
        timestamp: Date.now(),
      }));
    })
    .catch((err: any) => console.error('Failed to log poll chat entry in DB:', err));

  schedulePollTimer(poll.id, closesAt - Date.now());
}

export async function handlePollSubmit(ws: any, payload: any) {
  const { user, classId } = ws.data as any;
  if (user.role !== 'STUDENT') return;

  const { pollId, answer } = payload;
  if (!pollId || typeof answer !== 'string') {
    return send(ws, { type: 'POLL_ERROR', error: 'Missing pollId or answer.' });
  }

  const [poll] = await db.select().from(polls).where(eq(polls.id, pollId)).limit(1);
  if (!poll || poll.classId !== classId) {
    return send(ws, { type: 'POLL_ERROR', error: 'Poll not found.' });
  }
  // Server-enforced deadline — independent of whatever the client's own
  // countdown UI shows, which could be bypassed or simply drifted.
  if (poll.status !== 'OPEN' || Date.now() > poll.closesAt) {
    return send(ws, { type: 'POLL_ERROR', error: 'This poll has closed.' });
  }

  const existingSubmission = await db.select({ id: pollSubmissions.id }).from(pollSubmissions)
    .where(and(eq(pollSubmissions.pollId, pollId), eq(pollSubmissions.studentId, user.id))).limit(1);
  if (existingSubmission.length > 0) {
    return send(ws, { type: 'POLL_ERROR', error: 'You already answered this poll.' });
  }

  const enrolled = await isStudentEnrolled(classId, user.id);
  if (!enrolled) {
    return send(ws, { type: 'POLL_ERROR', error: 'You are not enrolled in this class.' });
  }

  const present = await isStudentPresent(classId, user.id);
  if (!present) {
    return send(ws, { type: 'POLL_ERROR', error: 'You must be present in the live class to submit.' });
  }

  const grade = poll.questionType === 'OBJECTIVE'
    ? gradeObjective(answer, poll.correctAnswer)
    : gradeSubjective(answer, poll.correctAnswer);

  const submittedAt = Date.now();
  const timeTakenMs = submittedAt - poll.startedAt;

  try {
    await db.insert(pollSubmissions).values({
      pollId,
      studentId: user.id,
      answerText: answer,
      isCorrect: grade.isCorrect,
      similarityScore: grade.similarityScore,
      submittedAt,
      timeTakenMs,
    });
  } catch (err: any) {
    // DB unique-constraint backstop for the one-submission rule (race between
    // the app-level check above and a near-simultaneous duplicate request).
    return send(ws, { type: 'POLL_ERROR', error: 'You already answered this poll.' });
  }

  send(ws, { type: 'POLL_SUBMIT_ACK', pollId, isCorrect: grade.isCorrect, timeTakenMs });

  // Opportunistic finalize if this submission happened to land right at/after
  // the deadline and the scheduled timer hasn't fired yet — finalizePoll's
  // atomic UPDATE...WHERE status='OPEN' makes this safe to race with the timer.
  if (Date.now() >= poll.closesAt) {
    finalizePoll(pollId).catch((err) => console.error('[Poll] Opportunistic finalize failed:', err));
  }
}

export async function handlePollClose(ws: any, payload: any) {
  const { user, classId } = ws.data as any;
  if (user.role !== 'TEACHER') return;
  const { pollId } = payload;
  if (!pollId) return;

  const [poll] = await db.select({ id: polls.id, classId: polls.classId }).from(polls).where(eq(polls.id, pollId)).limit(1);
  if (!poll || poll.classId !== classId) return;

  clearPollTimer(pollId);
  await finalizePoll(pollId);
}

function schedulePollTimer(pollId: string, delayMs: number) {
  clearPollTimer(pollId);
  const timer = setTimeout(() => {
    finalizePoll(pollId).catch((err) => console.error('[Poll] Timer finalize failed:', err));
  }, Math.max(0, delayMs));
  pollTimers.set(pollId, timer);
}

function clearPollTimer(pollId: string) {
  const timer = pollTimers.get(pollId);
  if (timer) {
    clearTimeout(timer);
    pollTimers.delete(pollId);
  }
}

// Idempotent by design (atomic UPDATE...WHERE status='OPEN') — safe to call
// from the scheduled timer, an opportunistic post-submit check, a manual
// POLL_CLOSE, and the periodic reconciliation sweep below, even if two of
// those race each other.
export async function finalizePoll(pollId: string): Promise<void> {
  clearPollTimer(pollId);

  const [poll] = await db.update(polls)
    .set({ status: 'CLOSED', closedAt: Date.now() })
    .where(and(eq(polls.id, pollId), eq(polls.status, 'OPEN')))
    .returning();
  if (!poll) return; // already finalized by a racing caller

  const leaderboard = await computePollLeaderboard(pollId);

  redis.publish(`classroom:chat:${poll.classId}`, JSON.stringify({
    event: 'POLL_CLOSED',
    pollId,
    top10: leaderboard.top10,
    totalSubmissions: leaderboard.totalSubmissions,
  }));

  // Per-student own-result, unicast (never broadcast — broadcasting every
  // student's individual correctness to everyone would leak who got it
  // wrong). Reuses the same private-Redis-channel idiom this file's
  // ws-controllers.ts already has for notificationsStream/inboxStream.
  for (const entry of leaderboard.ranked) {
    redis.publish(pollChannel(poll.classId, entry.studentId), JSON.stringify({
      event: 'POLL_YOUR_RESULT',
      pollId,
      rank: entry.rank,
      isCorrect: entry.isCorrect,
      timeTakenMs: entry.timeTakenMs,
      totalSubmissions: leaderboard.totalSubmissions,
    }));

    // A watching parent sees their own child's rank/time, not just the
    // shared top10 — fan out the same result to every parent linked to this
    // student, keyed by the PARENT's own id (matches how a parent's socket
    // subscribes to its own channel, see ws-controllers.ts's classroomStream.open —
    // publishing to the child's channel here would go nowhere, since a
    // parent's socket never subscribes under its child's id).
    const parents = await db.select({ parentId: parentStudentLink.parentId })
      .from(parentStudentLink).where(eq(parentStudentLink.studentId, entry.studentId));
    for (const p of parents) {
      redis.publish(pollChannel(poll.classId, p.parentId), JSON.stringify({
        event: 'POLL_YOUR_RESULT',
        pollId,
        rank: entry.rank,
        isCorrect: entry.isCorrect,
        timeTakenMs: entry.timeTakenMs,
        totalSubmissions: leaderboard.totalSubmissions,
        forChildId: entry.studentId,
      }));
    }
  }
}

// Covers the gap where an in-memory timer is lost on a service restart mid-poll
// (very reproducible in dev under `bun run --watch`) — without this, a poll
// stuck OPEN past its deadline would never broadcast a leaderboard, even
// though handlePollSubmit's own deadline check would still correctly reject
// late answers. Call once at service boot, then periodically.
export async function reconcileOpenPolls(): Promise<void> {
  const now = Date.now();
  const stale = await db.select({ id: polls.id }).from(polls)
    .where(and(eq(polls.status, 'OPEN'), lt(polls.closesAt, now)));
  for (const p of stale) {
    await finalizePoll(p.id).catch((err) => console.error('[Poll] Reconciliation finalize failed:', err));
  }

  // Re-arm timers for polls that are still open and not yet expired, so a
  // mid-poll restart doesn't just silently rely on the next sweep alone.
  const stillOpen = await db.select({ id: polls.id, closesAt: polls.closesAt }).from(polls)
    .where(and(eq(polls.status, 'OPEN'), gt(polls.closesAt, now)));
  for (const p of stillOpen) {
    schedulePollTimer(p.id, p.closesAt - now);
  }
}

export function startPollReconciliation(): void {
  reconcileOpenPolls().catch((err) => console.error('[Poll] Initial reconciliation failed:', err));
  setInterval(() => {
    reconcileOpenPolls().catch((err) => console.error('[Poll] Periodic reconciliation failed:', err));
  }, RECONCILE_INTERVAL_MS);
}
