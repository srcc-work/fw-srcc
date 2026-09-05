import { db } from '../../shared/db';
import { pollSubmissions, users } from '../../shared/schema';
import { eq } from 'drizzle-orm';

// Product/pedagogy judgment call, not a derived constant — kept here, named,
// so it's the one place to retune if 80% turns out too strict/loose in
// practice. Deliberately plain string similarity, not semantic embeddings
// (no external API dependency/cost for grading a classroom poll).
export const SUBJECTIVE_MATCH_THRESHOLD = 0.8;

function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ');
}

// Standard Levenshtein edit distance, O(n*m) with a rolling two-row table —
// classroom answer strings are short (a word or a short phrase), so this is
// trivially fast with no need for a library.
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prevRow = new Array(b.length + 1).fill(0).map((_, i) => i);
  let currRow = new Array(b.length + 1).fill(0);

  for (let i = 1; i <= a.length; i++) {
    currRow[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      currRow[j] = Math.min(
        currRow[j - 1] + 1, // insertion
        prevRow[j] + 1, // deletion
        prevRow[j - 1] + cost, // substitution
      );
    }
    [prevRow, currRow] = [currRow, prevRow];
  }
  return prevRow[b.length];
}

// 0-100 normalized similarity — 100 means identical after normalization, 0
// means completely different.
export function similarityScore(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  if (na.length === 0 && nb.length === 0) return 100;
  const maxLen = Math.max(na.length, nb.length);
  if (maxLen === 0) return 100;
  const distance = levenshtein(na, nb);
  return Math.round((1 - distance / maxLen) * 100);
}

export function gradeObjective(answer: string, correctAnswer: string): { isCorrect: boolean; similarityScore: null } {
  return { isCorrect: normalize(answer) === normalize(correctAnswer), similarityScore: null };
}

export function gradeSubjective(answer: string, correctAnswer: string): { isCorrect: boolean; similarityScore: number } {
  const score = similarityScore(answer, correctAnswer);
  return { isCorrect: score >= SUBJECTIVE_MATCH_THRESHOLD * 100, similarityScore: score };
}

export type LeaderboardEntry = {
  rank: number;
  studentId: string;
  name: string;
  isCorrect: boolean;
  timeTakenMs: number;
};

export type PollLeaderboard = {
  top10: LeaderboardEntry[];
  totalSubmissions: number;
  // Every entry, ranked — used internally to look up any one student's own
  // rank without a second query. Never sent over the wire as-is (that would
  // leak every student's correctness to everyone); callers slice out just
  // the entries they're allowed to see.
  ranked: LeaderboardEntry[];
};

// Shared by both the live finalize-poll broadcast and the replay history
// endpoint, so ranking logic (correctness first, then speed) never gets
// duplicated. Classroom-sized cohorts (dozens of rows) make ranking in
// application code — rather than a SQL window function — trivially fast,
// and matches this codebase's existing style of doing this kind of
// computation in JS (see getRecordingReplay's presenceIntervals/visibleEntries).
export async function computePollLeaderboard(pollId: string): Promise<PollLeaderboard> {
  const rows = await db
    .select({
      studentId: pollSubmissions.studentId,
      isCorrect: pollSubmissions.isCorrect,
      timeTakenMs: pollSubmissions.timeTakenMs,
      name: users.fullName,
    })
    .from(pollSubmissions)
    .innerJoin(users, eq(pollSubmissions.studentId, users.id))
    .where(eq(pollSubmissions.pollId, pollId));

  const sorted = [...rows].sort((a, b) => {
    if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
    return a.timeTakenMs - b.timeTakenMs;
  });

  const ranked: LeaderboardEntry[] = sorted.map((r, i) => ({
    rank: i + 1,
    studentId: r.studentId,
    name: r.name || 'Student',
    isCorrect: r.isCorrect,
    timeTakenMs: r.timeTakenMs,
  }));

  return { top10: ranked.slice(0, 10), totalSubmissions: ranked.length, ranked };
}
