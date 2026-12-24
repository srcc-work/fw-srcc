import { and, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../shared/db';
import type { AuthUser } from '../../shared/authMiddleware';
import { createNotification } from '../../shared/notificationHelper';
import { attendanceRecords, batches, batchStudents, classes, exams, homeworkAssignments, homeworkSubmissions, students, submissions, studentProfiles, users } from '../../shared/schema';
import { admissionNumber } from './admission';
import { HttpError, isoDate, oneOf, paging, requiredText, route, searchPattern, todayIST, addDays, istInstant } from './http';

/** When a student is listed as needing help. Shown on the page, so staff know what it means. */
export const CARE_RULES = { days: 60, attendanceBelow: 75, minClasses: 4, marksBelow: 40, homeworkMissed: 3 };
const REASONS = ['ATTENDANCE', 'MARKS', 'HOMEWORK', 'FEES'] as const;
const isAdmin = (user: AuthUser) => user.roles.includes('ADMIN');

export const listStudentCare = route(['ADMIN', 'TEACHER'], async ({ user, query }) => {
  const { limit, offset } = paging(query, 15);
  const like = searchPattern(query.q), reason = query.reason ? oneOf(query.reason, REASONS, 'Reason') : null, office = isAdmin(user);
  if (reason === 'FEES' && !office) throw new HttpError(403, 'Only the office can see fees.');
  const since = istInstant(addDays(todayIST(), -CARE_RULES.days)).toISOString(), sinceMs = Date.parse(since), now = new Date().toISOString(), today = istInstant(todayIST()).toISOString();
  const R = CARE_RULES;
  const found = sql`WITH scope AS (SELECT id, name FROM batches ${office ? sql`` : sql`WHERE teacher_id = ${user.id}`}),
    roster AS (SELECT bs.student_id, string_agg(DISTINCT s.name, ', ') AS batches FROM batch_students bs JOIN scope s ON s.id = bs.batch_id JOIN users u ON u.id = bs.student_id WHERE u.deleted_at IS NULL AND NOT u.is_banned GROUP BY bs.student_id),
    att AS (SELECT a.student_id, count(*) FILTER (WHERE a.status IN ('PRESENT', 'LATE'))::int AS came, count(*) FILTER (WHERE a.status <> 'EXCUSED')::int AS held FROM attendance_records a JOIN classes c ON c.id = a.class_id JOIN scope s ON s.id = c.batch_id WHERE c.scheduled_for >= ${since}::timestamp GROUP BY a.student_id),
    best AS (SELECT sub.student_id, sub.exam_id, max(sub.score * 100.0 / e.max_score) AS pct FROM submissions sub JOIN exams e ON e.id = sub.exam_id JOIN scope s ON s.id = e.batch_id WHERE sub.status <> 'IN_PROGRESS' AND sub.score IS NOT NULL AND e.max_score > 0 AND sub.submitted_at >= ${sinceMs} GROUP BY 1, 2),
    marks AS (SELECT student_id, round(avg(pct))::int AS pct, count(*)::int AS tests FROM best GROUP BY student_id),
    hw AS (SELECT bs.student_id, count(*)::int AS missed FROM homework_assignments h JOIN classes c ON c.id = h.class_id JOIN scope s ON s.id = c.batch_id JOIN batch_students bs ON bs.batch_id = c.batch_id AND bs.joined_at <= h.due_at
      WHERE h.due_at >= ${since}::timestamp AND h.due_at < ${now}::timestamp AND NOT EXISTS (SELECT 1 FROM homework_submissions x WHERE x.homework_id = h.id AND x.student_id = bs.student_id) GROUP BY bs.student_id),
    owed AS (${office ? sql`SELECT p.student_id, sum(i.amount)::int AS amount FROM fee_plans p JOIN fee_installments i ON i.fee_plan_id = p.id WHERE p.status = 'ACTIVE' AND i.status <> 'PAID' AND i.due_date < ${today}::timestamp GROUP BY p.student_id` : sql`SELECT NULL::uuid AS student_id, 0 AS amount WHERE false`}),
    told AS (SELECT user_id, max(created_at) AS at FROM notifications WHERE type = 'CARE_MESSAGE' GROUP BY user_id),
    listed AS (SELECT r.student_id AS id, u.full_name AS name, r.batches, round(att.came * 100.0 / NULLIF(att.held, 0))::int AS attendance, coalesce(att.held, 0) AS held, marks.pct AS marks, coalesce(marks.tests, 0) AS tests, coalesce(hw.missed, 0) AS missed, coalesce(owed.amount, 0) AS owed, told.at AS told_at,
      coalesce(att.held >= ${R.minClasses} AND att.came * 100 < ${R.attendanceBelow} * att.held, false) AS low_att, coalesce(marks.pct < ${R.marksBelow}, false) AS low_marks, coalesce(hw.missed >= ${R.homeworkMissed}, false) AS low_hw, coalesce(owed.amount > 0, false) AS low_fees
      FROM roster r JOIN users u ON u.id = r.student_id LEFT JOIN att ON att.student_id = r.student_id LEFT JOIN marks ON marks.student_id = r.student_id LEFT JOIN hw ON hw.student_id = r.student_id LEFT JOIN owed ON owed.student_id = r.student_id LEFT JOIN told ON told.user_id = r.student_id),
    care AS (SELECT * FROM listed WHERE (low_att OR low_marks OR low_hw OR low_fees) ${like ? sql`AND (name ILIKE ${like} OR batches ILIKE ${like})` : sql``})`;
  const pick = reason ? sql`WHERE ${{ ATTENDANCE: sql`low_att`, MARKS: sql`low_marks`, HOMEWORK: sql`low_hw`, FEES: sql`low_fees` }[reason]}` : sql``;
  const [rows, totals] = await Promise.all([
    db.execute(sql`${found} SELECT * FROM care ${pick} ORDER BY (low_att::int + low_marks::int + low_hw::int + low_fees::int) DESC, attendance ASC NULLS LAST, name, id LIMIT ${limit} OFFSET ${offset}`),
    db.execute(sql`${found} SELECT count(*)::int AS "ALL", count(*) FILTER (WHERE low_att)::int AS "ATTENDANCE", count(*) FILTER (WHERE low_marks)::int AS "MARKS", count(*) FILTER (WHERE low_hw)::int AS "HOMEWORK", count(*) FILTER (WHERE low_fees)::int AS "FEES" FROM care`),
  ]) as unknown as [any[], Record<string, number>[]];
  const counts = { ...totals[0] };
  if (!office) delete counts.FEES;
  return {
    students: rows.map((r) => ({
      id: r.id, name: r.name, batches: r.batches, attendance: r.attendance, held: r.held, marks: r.marks, tests: r.tests, homeworkMissed: r.missed, ...(office ? { owed: r.owed } : {}),
      toldAt: r.told_at ? new Date(`${String(r.told_at instanceof Date ? r.told_at.toISOString() : r.told_at).replace(' ', 'T').replace(/Z?$/, 'Z')}`).toISOString() : null,
      reasons: [r.low_att && 'ATTENDANCE', r.low_marks && 'MARKS', r.low_hw && 'HOMEWORK', r.low_fees && 'FEES'].filter(Boolean),
    })),
    total: counts[reason ?? 'ALL'], counts, rules: R,
  };
});

/** Null: every batch. Teachers see only what belongs to their own batches. */
async function batchesFor(user: AuthUser, studentId: string): Promise<{ id: string; name: string; subject: string }[]> {
  const rows = await db.select({ id: batches.id, name: batches.name, subject: batches.subject }).from(batchStudents).innerJoin(batches, eq(batches.id, batchStudents.batchId))
    .where(and(eq(batchStudents.studentId, studentId), isAdmin(user) || user.id === studentId ? undefined : eq(batches.teacherId, user.id)));
  if (!rows.length && user.id !== studentId && !isAdmin(user)) throw new HttpError(404, 'This student is not in any of your batches.');
  return rows;
}

export const messageStudent = route(['ADMIN', 'TEACHER'], async ({ user, params, body }) => {
  const message = requiredText(body.message, 'Message', 500);
  const [student] = await db.select({ id: students.id }).from(students).innerJoin(users, eq(users.id, students.id)).where(and(eq(students.id, params.studentId), isNull(users.deletedAt)));
  if (!student) throw new HttpError(404, 'Student not found.');
  await batchesFor(user, student.id);
  const [me] = await db.select({ name: users.fullName }).from(users).where(eq(users.id, user.id));
  await createNotification({ userId: student.id, category: 'SYSTEM', type: 'CARE_MESSAGE', title: isAdmin(user) ? 'A message from the office' : `A message from ${me?.name ?? 'your teacher'}`, message, metadata: { url: '/report-card' } });
  return {};
});

const list = (json: string | null): any[] => { try { const v = JSON.parse(json || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

/** Attendance, marks, homework and topics for one student over a period. Students get their own. */
export const getReportCard = route(['ADMIN', 'TEACHER', 'STUDENT'], async ({ user, params, query }) => {
  const own = !params.studentId;
  if (own && !user.roles.includes('STUDENT')) throw new HttpError(403, 'You do not have access to this.');
  if (!own && !user.roles.some((r) => r === 'ADMIN' || r === 'TEACHER')) throw new HttpError(403, 'You do not have access to this.');
  const studentId = own ? user.id : String(params.studentId);
  const to = query.to ? isoDate(query.to, 'To') : todayIST(), from = query.from ? isoDate(query.from, 'From') : addDays(to, -180);
  if (from > to) throw new HttpError(400, 'The end cannot be before the start.');
  const start = istInstant(from), end = istInstant(addDays(to, 1));
  const [person] = await db.select({ name: users.fullName, seq: studentProfiles.admissionSeq }).from(students).innerJoin(users, eq(users.id, students.id)).leftJoin(studentProfiles, eq(studentProfiles.studentId, users.id)).where(eq(students.id, studentId));
  if (!person) throw new HttpError(404, 'Student not found.');
  const mine = await batchesFor(user, studentId), ids = mine.map((b) => b.id), subjectOf = new Map(mine.map((b) => [b.id, b.subject]));
  const inTime = (col: any) => and(gte(col, start), sql`${col} < ${end.toISOString()}::timestamp`);
  const [att, tests, given] = !ids.length ? [[], [], []] : await Promise.all([
    db.select({ batchId: classes.batchId, status: attendanceRecords.status, n: sql<number>`count(*)::int` }).from(attendanceRecords).innerJoin(classes, eq(classes.id, attendanceRecords.classId)).where(and(eq(attendanceRecords.studentId, studentId), inArray(classes.batchId, ids), inTime(classes.scheduledFor))).groupBy(classes.batchId, attendanceRecords.status),
    db.select({ examId: exams.id, title: exams.title, category: exams.category, batchId: exams.batchId, score: submissions.score, maxScore: exams.maxScore, submittedAt: submissions.submittedAt, answers: submissions.answersJsonb, questions: exams.questionsJsonb }).from(submissions).innerJoin(exams, eq(exams.id, submissions.examId))
      .where(and(eq(submissions.studentId, studentId), inArray(exams.batchId, ids), sql`${submissions.status} <> 'IN_PROGRESS'`, gte(submissions.submittedAt, start.getTime()), sql`${submissions.submittedAt} < ${end.getTime()}`)),
    db.select({ batchId: classes.batchId, score: homeworkSubmissions.score, sent: homeworkSubmissions.id }).from(homeworkAssignments).innerJoin(classes, eq(classes.id, homeworkAssignments.classId)).innerJoin(batchStudents, and(eq(batchStudents.batchId, classes.batchId), eq(batchStudents.studentId, studentId)))
      .leftJoin(homeworkSubmissions, and(eq(homeworkSubmissions.homeworkId, homeworkAssignments.id), eq(homeworkSubmissions.studentId, studentId))).where(and(inArray(classes.batchId, ids), inTime(homeworkAssignments.dueAt), sql`${homeworkAssignments.dueAt} < now() AT TIME ZONE 'UTC'`, sql`(${batchStudents.joinedAt} <= ${homeworkAssignments.dueAt} OR ${homeworkSubmissions.id} IS NOT NULL)`)),
  ]);

  const best = new Map<string, (typeof tests)[number]>();
  for (const t of tests) if (!best.has(t.examId) || (t.score ?? -1) > (best.get(t.examId)!.score ?? -1)) best.set(t.examId, t);
  const subject = (t: { category: string | null; batchId: string | null }) => (t.category && t.category !== 'General' ? t.category : subjectOf.get(t.batchId ?? '') ?? 'General');
  const topics = new Map<string, { topic: string; subject: string; right: number; asked: number }>();
  for (const t of best.values()) {
    const answers = new Map(list(t.answers).map((a) => [a.qId, String(a.answer ?? '').trim().toLowerCase()]));
    for (const q of list(t.questions)) {
      if (!q.topic || q.type === 'short_answer') continue;
      const key = `${subject(t)}|${q.topic}`.toLowerCase(), seen = topics.get(key) ?? { topic: q.topic, subject: subject(t), right: 0, asked: 0 };
      seen.asked++;
      if (answers.get(q.qId) === String(q.correctAnswer).trim().toLowerCase()) seen.right++;
      topics.set(key, seen);
    }
  }
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a * 100) / b) : null);
  const scored = [...best.values()].filter((t) => t.score != null && t.maxScore > 0);
  const average = (rows: typeof scored) => (rows.length ? Math.round(rows.reduce((n, t) => n + (t.score! * 100) / t.maxScore, 0) / rows.length) : null);
  const counted = (rows: { status: string; n: number }[]) => { const n = (s: string) => rows.filter((r) => r.status === s).reduce((x, r) => x + r.n, 0); const came = n('PRESENT') + n('LATE'); return { present: n('PRESENT'), late: n('LATE'), absent: n('ABSENT'), excused: n('EXCUSED'), percent: pct(came, came + n('ABSENT')) }; };
  const names = [...new Set([...mine.map((b) => b.subject), ...scored.map(subject)])];
  return {
    student: { id: studentId, name: person.name, admissionNumber: person.seq ? admissionNumber(person.seq) : null, batches: mine.map((b) => b.name) },
    from, to, attendance: counted(att), averageMarks: average(scored),
    homework: { given: given.length, sent: given.filter((h) => h.sent).length },
    subjects: names.map((name) => { const own = new Set(mine.filter((b) => b.subject === name).map((b) => b.id)), rows = scored.filter((t) => subject(t) === name); return { name, attendance: counted(att.filter((a) => own.has(a.batchId!))).percent, tests: rows.length, marks: average(rows) }; }),
    tests: [...best.values()].sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0)).map((t) => ({ id: t.examId, title: t.title, subject: subject(t), score: t.score, maxScore: t.maxScore, on: t.submittedAt })),
    // One question says little: a topic is judged from three.
    topics: [...topics.values()].filter((t) => t.asked >= 3).map((t) => ({ topic: t.topic, subject: t.subject, asked: t.asked, percent: pct(t.right, t.asked)! })).sort((a, b) => a.percent - b.percent || b.asked - a.asked),
  };
});
