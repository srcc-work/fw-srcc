import { desc, eq } from 'drizzle-orm';
import { db } from '../../shared/db';
import { paging, route } from '../../shared/http';
import { batches, exams } from '../../shared/schema';

/** Every multiple-choice question from this teacher's own tests, once each, newest first. */
export const questionBank = route(['TEACHER'], async ({ user, query }) => {
  const { limit, offset } = paging(query, 15);
  const rows = await db.select({ title: exams.title, category: exams.category, subject: batches.subject, questions: exams.questionsJsonb }).from(exams).innerJoin(batches, eq(batches.id, exams.batchId))
    .where(eq(batches.teacherId, user.id)).orderBy(desc(exams.createdAt)).limit(400);
  const seen = new Map<string, any>();
  for (const exam of rows) {
    let list: any = [];
    try { list = JSON.parse(exam.questions || '[]'); } catch { /* an unreadable test has nothing to offer */ }
    for (const q of Array.isArray(list) ? list : []) {
      const text = String(q.text ?? '').trim();
      // A question with a picture means little without it, and pictures belong to their own test.
      if (!text || q.imageUrl || q.type === 'short_answer' || !Array.isArray(q.options) || q.options.length < 2 || !q.correctAnswer) continue;
      const key = `${text}|${q.options.join('|')}`.toLowerCase(), old = seen.get(key);
      if (old) { old.usedIn++; continue; }
      seen.set(key, { text, options: q.options.map(String), correctAnswer: String(q.correctAnswer), difficulty: q.difficulty ?? null, topic: q.topic ?? '', explanation: q.explanation ?? '', points: q.points ?? 1, subject: exam.category && exam.category !== 'General' ? exam.category : exam.subject, from: exam.title, usedIn: 1 });
    }
  }
  const all = [...seen.values()], words = String(query.q ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 10);
  const found = all.filter((q) => (!query.subject || q.subject === query.subject) && (!query.difficulty || q.difficulty === query.difficulty) && words.every((w) => `${q.text} ${q.topic} ${q.options.join(' ')}`.toLowerCase().includes(w)));
  return { questions: found.slice(offset, offset + limit), total: found.length, subjects: [...new Set(all.map((q) => q.subject))].sort() };
});
