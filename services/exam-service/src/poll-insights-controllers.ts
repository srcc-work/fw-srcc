import { db } from '../../shared/db';
import { polls, pollSubmissions, parentStudentLink } from '../../shared/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';

const error = (code: number, message: string) => {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status: code,
    headers: { 'Content-Type': 'application/json' },
  });
};

// Pure historical analytics over polls/poll_submissions — no live-classroom
// dependency, unlike live polls themselves. Owned by exam-service (not
// chat-webhook-service, which owns the live poll tables) to sit alongside
// the existing /parent/progress, /student/progress analytics routes,
// following that established precedent rather than adding a new analytics
// surface elsewhere. Since every service shares one Postgres, a read-only
// cross-service query against another service's tables is normal practice
// in this codebase (e.g. scheduling-service reading classRecordings).
async function computeInsights(studentId: string) {
  const rows = await db
    .select({
      isCorrect: pollSubmissions.isCorrect,
      timeTakenMs: pollSubmissions.timeTakenMs,
      submittedAt: pollSubmissions.submittedAt,
    })
    .from(pollSubmissions)
    .where(eq(pollSubmissions.studentId, studentId));

  const totalAttempted = rows.length;
  const correctCount = rows.filter((r) => r.isCorrect).length;
  const incorrectCount = totalAttempted - correctCount;
  const accuracyPct = totalAttempted > 0 ? Math.round((correctCount / totalAttempted) * 100) : 0;
  const avgTimeTakenMs = totalAttempted > 0 ? Math.round(rows.reduce((sum, r) => sum + r.timeTakenMs, 0) / totalAttempted) : 0;

  // Weekly buckets (Monday-anchored) for the trend chart — enough
  // resolution for a semester's worth of polls without needing a real
  // time-series store.
  const weekBuckets = new Map<string, { attempted: number; correct: number }>();
  for (const r of rows) {
    const d = new Date(r.submittedAt);
    const day = d.getUTCDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMonday));
    const key = monday.toISOString().slice(0, 10);
    const bucket = weekBuckets.get(key) || { attempted: 0, correct: 0 };
    bucket.attempted += 1;
    if (r.isCorrect) bucket.correct += 1;
    weekBuckets.set(key, bucket);
  }
  const series = Array.from(weekBuckets.entries())
    .map(([weekStart, b]) => ({ weekStart, attempted: b.attempted, correct: b.correct }))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart));

  return { totalAttempted, correctCount, incorrectCount, accuracyPct, avgTimeTakenMs, series };
}

export async function getParentPollInsights({ params, headers }: any) {
  const { studentId } = params;
  const authHeader = headers['authorization'];
  try {
    const parent = await verifyToken(authHeader);
    if (!parent.roles.includes('PARENT')) {
      return error(403, 'Forbidden: Only parents can view child poll insights.');
    }
    const link = await db
      .select()
      .from(parentStudentLink)
      .where(and(eq(parentStudentLink.parentId, parent.id), eq(parentStudentLink.studentId, studentId)))
      .limit(1);
    if (link.length === 0) {
      return error(403, 'Forbidden: You do not have registered permissions to monitor this student.');
    }
    const insights = await computeInsights(studentId);
    return { success: true, ...insights };
  } catch (err: any) {
    return error(401, err.message || 'Unauthorized');
  }
}

export async function getStudentPollInsights({ headers }: any) {
  const authHeader = headers['authorization'];
  try {
    const student = await verifyToken(authHeader);
    if (!student.roles.includes('STUDENT')) {
      return error(403, 'Forbidden: Only students can view their own poll insights.');
    }
    const insights = await computeInsights(student.id);
    return { success: true, ...insights };
  } catch (err: any) {
    return error(401, err.message || 'Unauthorized');
  }
}
