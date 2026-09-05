import { db } from '../../shared/db';
import { exams, submissions, classes, classEnrollments, parentStudentLink, users, examCheatLogs, batches, batchStudents } from '../../shared/schema';
import { eq, and, inArray, count, desc, sql } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { getCache, setCache, invalidateCachePattern } from '../../shared/redis';
import { createNotification, createBulkNotifications, createAuditLog, notifyStudentAndParents } from '../../shared/notificationHelper';
import { generateUploadUrl, signRecordingUrl } from '../../shared/storageUrl';

const error = (code: number, message: string) => {
  return new Response(JSON.stringify({ success: false, error: message }), {
    status: code,
    headers: { 'Content-Type': 'application/json' }
  });
};

function parseQuestions(questionsJsonb: string) {
  try {
    const parsed = JSON.parse(questionsJsonb || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseAnswers(answersJsonb: string) {
  try {
    const parsed = JSON.parse(answersJsonb || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function withoutAnswers(questions: any[]) {
  return questions.map(({ correctAnswer, ...question }) => question);
}

// Question images live in the same private bucket as recordings/avatars —
// stored as the raw object path, signed to a real fetchable URL only when
// actually served to a client, same pattern as signRecordingUrl/
// signAvatarUrls. Most exams have no image on most questions, so this is a
// no-op map for the common case.
async function signQuestionImages(questions: any[]): Promise<any[]> {
  return Promise.all(
    questions.map(async (q) => (q.imageUrl ? { ...q, imageUrl: await signRecordingUrl(q.imageUrl) } : q)),
  );
}

// A question's imageUrl reaches an edit form already signed (signQuestionImages,
// above) — editing any OTHER field on that question and saving round-trips
// the signed, hour-lived URL straight back into the save payload untouched.
// Storing that verbatim would silently expire the image in an hour. Strip it
// back to the stable public form before it's ever persisted.
function normalizeQuestionImageUrl(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  const clean = url.split('?')[0];
  return clean.includes('/object/sign/') ? clean.replace('/object/sign/', '/object/public/') : clean;
}

function normalizeQuestionImages(questions: any[]): any[] {
  return questions.map((q) => (q.imageUrl ? { ...q, imageUrl: normalizeQuestionImageUrl(q.imageUrl) } : q));
}

// A question needs SOME content to answer (text or an image — a purely
// visual question is fine), and every auto-graded type (anything but
// short_answer, which is free text reviewed manually by the teacher) needs
// a correct-answer key or grading has nothing to compare the submission to.
function validateQuestions(questions: any[]): string | null {
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const hasText = typeof q.text === 'string' && q.text.trim().length > 0;
    const hasImage = typeof q.imageUrl === 'string' && q.imageUrl.trim().length > 0;
    if (!hasText && !hasImage) {
      return `Question ${i + 1} needs either text or an image.`;
    }
    if (q.type !== 'short_answer' && (!q.correctAnswer || !String(q.correctAnswer).trim())) {
      return `Question ${i + 1} needs a correct answer.`;
    }
  }
  return null;
}

// Server-clock-only window check — never trust a client-supplied "now".
// startTime/endTime are stored as absolute instants, so comparing against
// Date.now() (UTC epoch ms) is timezone-agnostic by construction; whichever
// timezone the teacher/student is physically in, the same instant opens/closes
// the exam for everyone at once.
function getExamWindowState(exam: { startTime: Date | string | null; endTime: Date | string | null }, now: number): 'NOT_STARTED' | 'OPEN' | 'ENDED' {
  const start = exam.startTime ? new Date(exam.startTime).getTime() : null;
  const end = exam.endTime ? new Date(exam.endTime).getTime() : null;
  if (start !== null && now < start) return 'NOT_STARTED';
  if (end !== null && now > end) return 'ENDED';
  return 'OPEN';
}

// IN_PROGRESS is the only non-final state a submission can be in — everything
// else (SUBMITTED / COMPLETED / TERMINATED) means the attempt is over and no
// further answers, resumes, or raw question content may be served for it.
function isTerminalStatus(status: string): boolean {
  return status !== 'IN_PROGRESS';
}

function computeGrade(questionsJsonb: string, answers: any[]) {
  const parsedQuestions = parseQuestions(questionsJsonb);
  const totalQuestions = parsedQuestions.length;
  const totalPoints = parsedQuestions.reduce((sum: number, q: any) => sum + (q.points || 1), 0);
  let correctCount = 0;
  let earnedPoints = 0;
  let manualReviewCount = 0;

  // Grade each submitted answer against the correct_answer key. Short-answer
  // questions have no reliable exact-match key — they're free text, so they're
  // excluded from auto-grading and flagged for a teacher to review manually
  // (no fabricated auto-score for them).
  answers.forEach((submitted: any) => {
    const question = parsedQuestions.find((q: any) => q.qId === submitted.qId);
    if (!question) return;
    if (question.type === 'short_answer') {
      manualReviewCount++;
      return;
    }
    const isCorrect = String(submitted.answer).trim().toLowerCase() === String(question.correctAnswer).trim().toLowerCase();
    if (isCorrect) {
      correctCount++;
      earnedPoints += question.points || 1;
    }
  });

  return { totalQuestions, totalPoints, correctCount, earnedPoints, manualReviewCount };
}

// Single choke point for ending a submission — used by a normal student
// submit, a server-detected timeout, and a 3-strike integrity termination
// alike, so every path grades identically and updates the row with the same
// atomic IN_PROGRESS-only guard (prevents a duplicate/concurrent finalize from
// double-processing the same attempt).
async function finalizeSubmission(opts: {
  submissionId: string;
  examId: string;
  studentId: string;
  answers: any[];
  statusValue: 'SUBMITTED' | 'TERMINATED';
  reasonPrefix?: string;
  submittedAtOverride?: number;
}): Promise<{ submission: any; score: number; maxScore: number; feedback: string } | null> {
  const { submissionId, examId, studentId, answers, statusValue, reasonPrefix, submittedAtOverride } = opts;

  const examRows = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
  if (examRows.length === 0) return null;
  const targetExam = examRows[0];

  const { totalQuestions, totalPoints, correctCount, manualReviewCount, earnedPoints } = computeGrade(targetExam.questionsJsonb, answers);
  const calculatedScore = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * targetExam.maxScore) : 0;

  const baseFeedback = manualReviewCount > 0
    ? `Auto-graded: ${correctCount}/${totalQuestions - manualReviewCount} auto-gradable answers correct. ${manualReviewCount} short-answer response(s) await manual review.`
    : `Auto-graded: ${correctCount}/${totalQuestions} correct answers.`;
  const feedback = reasonPrefix ? `${reasonPrefix} ${baseFeedback}` : baseFeedback;

  const updateResult = await db.update(submissions)
    .set({
      answersJsonb: JSON.stringify(answers),
      score: calculatedScore,
      status: statusValue,
      teacherFeedback: feedback,
      submittedAt: submittedAtOverride ?? Date.now(),
    })
    .where(and(eq(submissions.id, submissionId), eq(submissions.status, 'IN_PROGRESS')))
    .returning();

  if (updateResult.length === 0) return null; // already finalized by a concurrent request/tab

  const updatedSubmission = updateResult[0];

  try {
    await invalidateCachePattern('exams:*');
    const studentRows = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, studentId)).limit(1);
    const studentName = studentRows[0]?.fullName || 'A student';
    if (targetExam.batchId) {
      const batchRows = await db.select({ teacherId: batches.teacherId }).from(batches).where(eq(batches.id, targetExam.batchId)).limit(1);
      if (batchRows.length > 0) {
        await createBulkNotifications([batchRows[0].teacherId], {
          category: 'EXAM',
          type: statusValue === 'TERMINATED' ? 'EXAM_TERMINATED' : 'EXAM_SUBMITTED',
          title: statusValue === 'TERMINATED' ? 'Exercise Terminated — Integrity Violation' : 'Exercise Submission Received',
          message: statusValue === 'TERMINATED'
            ? `${studentName}'s attempt on "${targetExam.title}" was auto-terminated after repeated integrity violations.`
            : `${studentName} has submitted "${targetExam.title}".`,
          metadata: { examId, submissionId, batchId: targetExam.batchId },
        });
      }
    }
    // Parent notification is separate from the teacher one above (different
    // recipients, different wording — "your child" vs a student's real name
    // to a teacher who already knows their roster) and doesn't depend on the
    // exam having a batchId, since a submission always has a studentId.
    await notifyStudentAndParents(studentId, {
      category: 'EXAM',
      type: statusValue === 'TERMINATED' ? 'EXAM_TERMINATED' : 'EXAM_SUBMITTED',
      title: statusValue === 'TERMINATED' ? 'Test terminated — integrity violation' : 'Test submitted',
      parentMessage: statusValue === 'TERMINATED'
        ? `${studentName}'s attempt on "${targetExam.title}" was auto-terminated after repeated integrity violations.`
        : `${studentName} submitted "${targetExam.title}" — scored ${calculatedScore}/${targetExam.maxScore}.`,
      metadata: { examId, submissionId, score: calculatedScore, maxScore: targetExam.maxScore },
    });
    await createAuditLog(
      // 'EXAM_TERMINATED' isn't (and shouldn't need to be) its own DB enum
      // value — the message text below carries the distinction for anyone
      // reading the admin audit trail.
      'EXAM_SUBMITTED',
      `Student ${statusValue === 'TERMINATED' ? 'was auto-terminated on' : 'submitted'} exam "${targetExam.title}" — scored ${calculatedScore}/${targetExam.maxScore}`,
      studentId,
      { examId, score: calculatedScore, maxScore: targetExam.maxScore, submissionId }
    );
  } catch (err) {
    console.warn('[Redis/Notify/Audit] Failed to invalidate cache, notify, or log audit:', err);
  }

  return { submission: updatedSubmission, score: calculatedScore, maxScore: targetExam.maxScore, feedback };
}

// Server-authoritative time-up check — called on every getExam/startExam/
// submitExam touch of an IN_PROGRESS submission. A client's own countdown
// timer is decorative; this is what actually ends the attempt once its
// stored expiresAt (stamped once at startExam, never trusted from the
// client) has passed, grading whatever answers were last saved via the
// incremental progress-save endpoint.
async function autoFinalizeIfExpired(submission: any): Promise<any> {
  if (!submission || submission.status !== 'IN_PROGRESS') return submission;
  if (!submission.expiresAt || Date.now() <= submission.expiresAt) return submission;

  const answers = parseAnswers(submission.answersJsonb);
  const result = await finalizeSubmission({
    submissionId: submission.id,
    examId: submission.examId,
    studentId: submission.studentId,
    answers,
    statusValue: 'SUBMITTED',
    reasonPrefix: 'Auto-submitted: time expired.',
    submittedAtOverride: submission.expiresAt,
  });
  if (result) return result.submission;

  // A concurrent request finalized it first — read back the current row.
  const fresh = await getStudentSubmission(submission.examId, submission.studentId);
  return fresh || submission;
}

async function getStudentSubmission(examId: string, studentId: string) {
  const rows = await db.select()
    .from(submissions)
    .where(and(eq(submissions.examId, examId), eq(submissions.studentId, studentId)));
  if (rows.length === 0) return null;
  const submitted = rows.find(r => r.status === 'SUBMITTED' || r.status === 'COMPLETED');
  return submitted || rows[0];
}

// 0. Teacher Endpoint: Get a signed upload URL for a question image —
// mirrors auth-service's generateAvatarUploadUrl exactly (same private
// bucket, same createSignedUploadUrl-then-PUT-then-store-the-path flow),
// just a different folder so question images don't mix with avatars.
export async function generateExamImageUploadUrl({ headers, body, set }: any) {
  let teacher;
  try {
    teacher = await verifyToken(headers['authorization']);
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message || 'Unauthorized' };
  }
  if (!teacher.roles.includes('TEACHER') && !teacher.roles.includes('ADMIN')) {
    set.status = 403;
    return { success: false, error: 'Forbidden: Only teachers can upload exercise images.' };
  }

  const { fileName } = body;
  if (!fileName) {
    set.status = 400;
    return { success: false, error: 'fileName is required.' };
  }

  const uploadData = await generateUploadUrl(fileName, 'exam-question-images');
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL' };
  }

  return { success: true, ...uploadData };
}

// 1. Teacher Endpoint: Create a new exam
export async function createExam({ body, headers}: any) {
  const { batchId, classId, title, description, maxScore, questions, startTime, endTime, durationMinutes, category, status } = body;
  const authHeader = headers['authorization'];

  try {
    const teacher = await verifyToken(authHeader);
    if (!teacher.roles.includes('TEACHER') && !teacher.roles.includes('ADMIN')) {
      return error(403, 'Forbidden: Only teachers can publish exams.');
    }

    if (!batchId) {
      return error(400, 'batchId is required.');
    }

    const validationError = validateQuestions(questions || []);
    if (validationError) return error(400, validationError);

    // If batchId, verify teacher owns this batch
    if (batchId && !teacher.roles.includes('ADMIN')) {
      const batchRows = await db.select().from(batches).where(eq(batches.id, batchId)).limit(1);
      if (batchRows.length === 0) return error(404, 'Batch not found.');
      if (batchRows[0].teacherId !== teacher.id) {
        return error(403, 'Forbidden: You do not own this batch.');
      }
    }



    const [newExam] = await db.insert(exams)
      .values({
        batchId: batchId || null,
        classId: classId || null,
        title, description: description || null,
        maxScore, startTime: startTime ? new Date(startTime) : null,
        endTime: endTime ? new Date(endTime) : null,
        durationMinutes: durationMinutes || 60,
        status: status || 'DRAFT',
        category: category || 'General',
        questionsJsonb: JSON.stringify(normalizeQuestionImages(questions))
      })
      .returning();

    try {
      await invalidateCachePattern('exams:*');

      // Only notify students immediately if this exam was created already
      // PUBLISHED (rare — the normal flow is DRAFT now, PUBLISHED later via
      // updateExam). Notifying on every DRAFT creation told students "new
      // exercise available" for an exam that listStudentExams wouldn't even
      // return yet (it only surfaces status='PUBLISHED'), which read as the
      // exercise silently never showing up.
      if (batchId && newExam.status === 'PUBLISHED') {
        const batchEnrollments = await db.select({ studentId: batchStudents.studentId })
          .from(batchStudents).where(eq(batchStudents.batchId, batchId));
        if (batchEnrollments.length > 0) {
          await createBulkNotifications(batchEnrollments.map(e => e.studentId), {
            category: 'EXAM', type: 'EXAM_PUBLISHED',
            title: 'New Exercise Available',
            message: `A new exercise "${title}" is available for your batch.`,
            metadata: { examId: newExam.id, batchId },
            email: true,
          });
        }
      }
    } catch (err) {
      console.warn('[Redis/Notify] Failed to invalidate cache or notify:', err);
    }

    return {
      success: true, message: 'Exam created successfully.',
      exam: { id: newExam.id, title: newExam.title, maxScore: newExam.maxScore, status: newExam.status }
    };
  } catch (err: any) {
    console.error('Create Exam Error:', err);
    if (err.message.startsWith('Unauthorized:')) return error(401, err.message);
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 1.1 Teacher Endpoint: Update an existing exam
export async function updateExam({ params, body, headers}: any) {
  const { id } = params;
  const { title, description, maxScore, questions, startTime, endTime, durationMinutes, category, status } = body;
  const authHeader = headers['authorization'];

  try {
    const teacher = await verifyToken(authHeader);
    if (!teacher.roles.includes('TEACHER') && !teacher.roles.includes('ADMIN')) {
      return error(403, 'Forbidden: Only teachers can update exams.');
    }

    const targetExam = await db.select().from(exams).where(eq(exams.id, id)).limit(1);
    if (targetExam.length === 0) return error(404, 'Not Found: Exam does not exist.');

    if (!teacher.roles.includes('ADMIN') && targetExam[0].batchId) {
      const batchRows = await db.select().from(batches).where(eq(batches.id, targetExam[0].batchId)).limit(1);
      if (batchRows.length === 0 || batchRows[0].teacherId !== teacher.id) {
        return error(403, 'Forbidden: You do not own this exam.');
      }
    }

    // `questions` reaches here with each imageUrl already re-signed
    // (getExam's signQuestionImages feeds the edit form) — comparing that
    // straight against the stored JSON would false-positive on the token
    // alone even when nothing about the question actually changed. Normalize
    // before comparing AND before storing, so an unrelated edit (title,
    // duration, ...) on a published exam with an image doesn't get wrongly
    // blocked here, and a real question edit doesn't persist a URL that
    // expires in an hour.
    const normalizedQuestions = questions ? normalizeQuestionImages(questions) : questions;

    if (questions) {
      const validationError = validateQuestions(questions);
      if (validationError) return error(400, validationError);
    }

    // Check if the exam is already published and we are trying to edit questions
    if (targetExam[0].status === 'PUBLISHED' && targetExam[0].questionsJsonb !== JSON.stringify(normalizedQuestions)) {
      return error(400, 'Bad Request: Cannot modify questions of a published exam.');
    }

    const wasPublished = targetExam[0].status === 'PUBLISHED';
    const [updatedExam] = await db.update(exams)
      .set({
        title,
        description: description || null,
        maxScore,
        startTime: startTime ? new Date(startTime) : null,
        endTime: endTime ? new Date(endTime) : null,
        durationMinutes: durationMinutes || 60,
        status: status || targetExam[0].status,
        category: category || 'General',
        questionsJsonb: JSON.stringify(normalizedQuestions),
        updatedAt: new Date()
      })
      .where(eq(exams.id, id))
      .returning();

    try {
      await invalidateCachePattern('exams:*');

      // Notify students exactly when the exam actually becomes visible to
      // them (DRAFT -> PUBLISHED), not at creation time — see createExam.
      if (!wasPublished && updatedExam.status === 'PUBLISHED' && updatedExam.batchId) {
        const batchEnrollments = await db.select({ studentId: batchStudents.studentId })
          .from(batchStudents).where(eq(batchStudents.batchId, updatedExam.batchId));
        if (batchEnrollments.length > 0) {
          await createBulkNotifications(batchEnrollments.map(e => e.studentId), {
            category: 'EXAM', type: 'EXAM_PUBLISHED',
            title: 'New Exercise Available',
            message: `A new exercise "${updatedExam.title}" is available for your batch.`,
            metadata: { examId: updatedExam.id, batchId: updatedExam.batchId },
            email: true,
          });
        }
      }
    } catch (err) {
      console.warn('[Redis/Notify] Failed to invalidate cache or notify:', err);
    }

    return { success: true, message: 'Exam updated successfully.', exam: updatedExam };
  } catch (err: any) {
    if (err.message.startsWith('Unauthorized:')) return error(401, err.message);
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 1.2 Teacher Endpoint: Delete an exam
export async function deleteExam({ params, headers}: any) {
  const { id } = params;
  const authHeader = headers['authorization'];

  try {
    const teacher = await verifyToken(authHeader);
    if (!teacher.roles.includes('TEACHER') && !teacher.roles.includes('ADMIN')) {
      return error(403, 'Forbidden: Only teachers can delete exams.');
    }

    const targetExam = await db.select().from(exams).where(eq(exams.id, id)).limit(1);
    if (targetExam.length === 0) return error(404, 'Not Found: Exam does not exist.');

    if (!teacher.roles.includes('ADMIN') && targetExam[0].batchId) {
      const batchRows = await db.select().from(batches).where(eq(batches.id, targetExam[0].batchId)).limit(1);
      if (batchRows.length === 0 || batchRows[0].teacherId !== teacher.id) {
        return error(403, 'Forbidden: You do not own this exam.');
      }
    }

    await db.delete(exams).where(eq(exams.id, id));
    try {
      await invalidateCachePattern('exams:*');
    } catch (err) {
      console.warn('[Redis] Failed to invalidate cache:', err);
    }
    return { success: true, message: 'Exam deleted successfully.' };
  } catch (err: any) {
    if (err.message.startsWith('Unauthorized:')) return error(401, err.message);
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 1.3 Student Endpoint: Log a cheat attempt
export async function logCheatAttempt({ body, headers}: any) {
  const { examId, eventType, details, timestamp } = body;
  const authHeader = headers['authorization'];

  try {
    const student = await verifyToken(authHeader);
    if (!student.roles.includes('STUDENT')) {
      return error(403, 'Forbidden: Invalid role for this action.');
    }

    // Resolve the submission server-side rather than trusting a client-sent
    // submissionId (the frontend never actually sends one) — without this,
    // every cheat log landed with submissionId=null and silently never
    // showed up on the teacher/admin submission review, no matter how many
    // strikes a student racked up.
    let existingSub = await getStudentSubmission(examId, student.id);

    const [newLog] = await db.insert(examCheatLogs)
      .values({
        studentId: student.id,
        examId: examId,
        submissionId: existingSub?.id || null,
        eventType: eventType,
        details: details || null,
        timestamp: timestamp || Date.now()
      })
      .returning();

    // Increment strikes on the active submission. This is the authoritative
    // strike counter — the client tells us WHAT happened (tab switch, devtools,
    // fullscreen exit, ...) but the server decides when the limit is hit and
    // acts on it, since a tampered client could otherwise just stop reporting
    // strikes 3+ and keep going.
    const MAX_STRIKES = 3;
    let terminated = false;
    let terminatedSubmission: any = null;
    // Returned to the client so it displays the real server count instead
    // of blindly incrementing its own local counter (which used to drift
    // from the server whenever a request failed or raced another one).
    let currentStrikes: number | null = existingSub?.strikes ?? null;

    if (existingSub && existingSub.status === 'IN_PROGRESS') {
      existingSub = await autoFinalizeIfExpired(existingSub);
    }

    if (existingSub && existingSub.status === 'IN_PROGRESS') {
      // Atomic increment, not read-then-write — two near-simultaneous
      // violations (a quick double app-switch, or a strike landing right as
      // a WS reconnect fires another) previously both read the same
      // `existingSub.strikes` before either write committed, so one
      // increment silently got lost. `RETURNING` gives back the real
      // post-increment value instead of trusting the pre-fetched one.
      const [updatedSub] = await db.update(submissions)
        .set({ strikes: sql`${submissions.strikes} + 1` })
        .where(and(eq(submissions.id, existingSub.id), eq(submissions.status, 'IN_PROGRESS')))
        .returning();
      // No row updated means another request already moved this submission
      // out of IN_PROGRESS (e.g. a concurrent submit/auto-finalize) between
      // the read above and this write — nothing left to increment or act on.
      const nextStrikes = updatedSub?.strikes;
      if (nextStrikes !== undefined) currentStrikes = nextStrikes;

      if (nextStrikes !== undefined && nextStrikes >= MAX_STRIKES) {
        // Grade and lock the attempt server-side right now, off whatever
        // answers were last saved via the progress-save endpoint — the
        // frontend is expected to stop rendering the exam once it sees
        // `terminated: true`, but even if it doesn't, submitExam/getExam
        // will independently see this submission as terminal from here on.
        const finalized = await finalizeSubmission({
          submissionId: existingSub.id,
          examId,
          studentId: student.id,
          answers: parseAnswers(existingSub.answersJsonb),
          statusValue: 'TERMINATED',
          reasonPrefix: `Terminated: reached ${nextStrikes} integrity violations (limit ${MAX_STRIKES}).`,
        });
        if (finalized) {
          terminated = true;
          terminatedSubmission = {
            id: finalized.submission.id,
            status: finalized.submission.status,
            score: finalized.score,
            maxScore: finalized.maxScore,
            feedback: finalized.feedback,
            startedAt: finalized.submission.startedAt,
            submittedAt: finalized.submission.submittedAt,
            strikes: finalized.submission.strikes,
          };
        } else {
          // Already finalized by a concurrent request (e.g. the client's own
          // near-simultaneous submit) — still terminal, just report as such.
          terminated = true;
        }
      }
    }

    return { success: true, logId: newLog.id, terminated, strikes: currentStrikes, submission: terminatedSubmission };
  } catch (err: any) {
    if (err.message.startsWith('Unauthorized:')) return error(401, err.message);
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

export async function startExam({ params, headers}: any) {
  const { id: examId } = params;
  const authHeader = headers['authorization'];

  try {
    const student = await verifyToken(authHeader);
    if (!student.roles.includes('STUDENT')) return error(403, 'Forbidden: Only students can start exams.');

    const examRecords = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
    if (examRecords.length === 0) return error(404, `Exam not found.`);
    const targetExam = examRecords[0];



    // Check access: batch membership
    let hasAccess = false;

    if (targetExam.batchId) {
      const batchMembership = await db.select()
        .from(batchStudents)
        .where(and(eq(batchStudents.batchId, targetExam.batchId), eq(batchStudents.studentId, student.id)))
        .limit(1);
      if (batchMembership.length > 0) hasAccess = true;
    }

    if (!hasAccess) return error(403, 'Forbidden: Not enrolled in the course or batch associated with this exam.');

    let submission = await getStudentSubmission(examId, student.id);

    // Resuming an existing attempt whose stored deadline has quietly passed
    // (student left the tab open past their time, then came back) must be
    // caught here too, not just in getExam/submitExam — otherwise "start"
    // would hand back a live IN_PROGRESS session past its own expiry. If it's
    // now terminal, that's not an error here — the caller (loadExam on the
    // frontend) always follows this up with a getExam call that resolves the
    // terminal state into a proper result view, same as a normal completed
    // exam.
    if (submission) submission = await autoFinalizeIfExpired(submission);

    // Gate only the creation of a brand-new attempt — a student who already
    // has a submission (IN_PROGRESS or graded) started it legitimately while
    // the window was open, so resuming/re-fetching it here must not be
    // blocked just because the clock has since moved past startTime/endTime.
    if (!submission) {
      if (targetExam.status !== 'PUBLISHED') {
        return error(403, 'Forbidden: This exercise is not open yet.');
      }
      const windowState = getExamWindowState(targetExam, Date.now());
      if (windowState === 'NOT_STARTED') {
        return error(403, 'Forbidden: This exercise has not opened yet.');
      }
      if (windowState === 'ENDED') {
        return error(403, 'Forbidden: This exercise window has closed.');
      }
    }

    if (!submission) {
      const startedAt = Date.now();
      // Absolute deadline stamped once, server-side, at the moment of
      // starting — duration-based cutoff capped by the exam's own hard
      // endTime if that comes sooner. Never recomputed from a client value.
      let expiresAt = startedAt + (targetExam.durationMinutes || 60) * 60000;
      if (targetExam.endTime) {
        const hardEnd = new Date(targetExam.endTime).getTime();
        if (hardEnd < expiresAt) expiresAt = hardEnd;
      }
      const [newSub] = await db.insert(submissions)
        .values({
          examId,
          studentId: student.id,
          status: 'IN_PROGRESS',
          startedAt,
          expiresAt,
          strikes: 0,
        })
        .returning();
      submission = newSub;
    }

    try {
      await invalidateCachePattern('exams:*');
    } catch (err) {
      console.warn('[Redis] Failed to invalidate cache:', err);
    }

    return {
      success: true,
      submission: {
        id: submission.id,
        status: submission.status,
        startedAt: submission.startedAt,
        expiresAt: submission.expiresAt,
        strikes: submission.strikes
      }
    };
  } catch (err: any) {
    if (err.message.startsWith('Unauthorized:')) return error(401, err.message);
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 2. Student Endpoint: Submit an exam and receive automated grading
export async function submitExam({ params, body, headers}: any) {
  const { id: examId } = params;
  const { answers } = body; // Expected: { answers: [{ qId: number, answer: string }] }
  const authHeader = headers['authorization'];

  try {
    const student = await verifyToken(authHeader);
    if (!student.roles.includes('STUDENT')) {
      return error(403, 'Forbidden: Only students can submit exam sheets.');
    }

    // Fetch the target exam details
    const examRecords = await db.select().from(exams).where(eq(exams.id, examId)).limit(1);
    if (examRecords.length === 0) {
      return error(404, `Not Found: Exam with ID "${examId}" does not exist.`);
    }

    const targetExam = examRecords[0];

    let hasAccess = false;
    if (!hasAccess && targetExam.batchId) {
      const bm = await db.select().from(batchStudents)
        .where(and(eq(batchStudents.batchId, targetExam.batchId), eq(batchStudents.studentId, student.id)))
        .limit(1);
      if (bm.length > 0) hasAccess = true;
    }
    if (!hasAccess) {
      return error(403, 'Forbidden: You are not enrolled in the course or batch associated with this exam.');
    }

    let existingSub = await getStudentSubmission(examId, student.id);
    if (!existingSub) {
      return error(400, 'Bad Request: Exam session not started.');
    }

    // Server-side time-up check happens BEFORE we even look at the client's
    // submitted answers — if the stored deadline already passed, this submit
    // request is too late; whatever was last saved via progress-save is what
    // gets graded, not whatever the client is trying to sneak in right now.
    existingSub = await autoFinalizeIfExpired(existingSub);
    if (!existingSub || isTerminalStatus(existingSub.status)) {
      return error(400, 'Bad Request: Exam session not started or already ended.');
    }

    const finalized = await finalizeSubmission({
      submissionId: existingSub.id,
      examId,
      studentId: student.id,
      answers,
      statusValue: 'SUBMITTED',
    });

    if (!finalized) {
      return error(400, 'Bad Request: Exam has already been submitted or could not be updated.');
    }

    return {
      success: true,
      message: 'Exam submitted and graded successfully.',
      submissionId: finalized.submission.id,
      score: finalized.score,
      maxScore: targetExam.maxScore,
      feedback: finalized.feedback
    };
  } catch (err: any) {
    console.error('Submit Exam Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      return error(401, err.message);
    }
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 2.4. Student Endpoint: Incrementally persist in-progress answers so a
// server-detected timeout (autoFinalizeIfExpired) or integrity termination
// (logCheatAttempt) has something real to grade instead of an empty sheet.
// Never accepts a submit on a non-IN_PROGRESS or expired submission — this is
// a save, not an alternate path to extend or reopen a finished attempt.
export async function saveExamProgress({ params, body, headers }: any) {
  const { id: examId } = params;
  const { answers } = body;
  const authHeader = headers['authorization'];

  try {
    const student = await verifyToken(authHeader);
    if (!student.roles.includes('STUDENT')) {
      return error(403, 'Forbidden: Only students can save exam progress.');
    }

    let submission = await getStudentSubmission(examId, student.id);
    if (!submission) {
      return error(400, 'Bad Request: Exam session not started.');
    }

    submission = await autoFinalizeIfExpired(submission);
    if (!submission || isTerminalStatus(submission.status)) {
      return error(400, 'Bad Request: This exercise has already ended.');
    }

    await db.update(submissions)
      .set({ answersJsonb: JSON.stringify(Array.isArray(answers) ? answers : []) })
      .where(and(eq(submissions.id, submission.id), eq(submissions.status, 'IN_PROGRESS')));

    return { success: true };
  } catch (err: any) {
    if (err.message.startsWith('Unauthorized:')) return error(401, err.message);
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 2.5. Student Endpoint: List available practice/test sets.
export async function listStudentExams({ headers}: any) {
  const authHeader = headers['authorization'];

  try {
    const student = await verifyToken(authHeader);
    if (!student.roles.includes('STUDENT') && !student.roles.includes('ADMIN')) {
      return error(403, 'Forbidden: Only students can view their exams.');
    }

    const cacheKey = `exams:student:${student.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached student exams:', err);
    }

    // New: batch-based exams
    const batchExamRows = await db.select({
      exam: exams,
      batch: batches
    })
      .from(batchStudents)
      .innerJoin(batches, eq(batchStudents.batchId, batches.id))
      .innerJoin(exams, eq(exams.batchId, batches.id))
      .where(and(eq(batchStudents.studentId, student.id), eq(exams.status, 'PUBLISHED')))
      .orderBy(desc(exams.createdAt));

    const studentSubmissions = await db.select()
      .from(submissions)
      .where(eq(submissions.studentId, student.id));

    const submissionByExam = new Map();
    for (const submission of studentSubmissions) {
      const existing = submissionByExam.get(submission.examId);
      if (!existing || submission.status === 'SUBMITTED' || submission.status === 'COMPLETED') {
        submissionByExam.set(submission.examId, submission);
      }
    }

    // Merge both sources, dedup by exam id
    const seenIds = new Set<string>();
    const allExamItems: any[] = [];



    const now = Date.now();
    for (const row of batchExamRows) {
      if (seenIds.has(row.exam.id)) continue;
      seenIds.add(row.exam.id);
      const questions = parseQuestions(row.exam.questionsJsonb);
      const submission = submissionByExam.get(row.exam.id);
      // A submission row existing at all used to be enough to call this
      // COMPLETED — but a student who tapped in, saw the timer start, then
      // left without finishing has a submission whose own `status` is still
      // IN_PROGRESS. Labeling that COMPLETED locked them out of a real
      // review-vs-resume decision downstream (getExam/the attempt screen
      // correctly resume an IN_PROGRESS submission — this list just lied
      // about it being done). Only a genuinely terminal submission counts.
      const isDone = !!submission && submission.status !== 'IN_PROGRESS';
      // A published exam with a real endTime that's already passed and no
      // submission on file is genuinely missed, not still "available" —
      // previously this stayed AVAILABLE forever regardless of the window.
      const isMissed = !submission && !!row.exam.endTime && row.exam.endTime.getTime() < now;
      // A future startTime with no submission means the student can see it's
      // coming but can't open/start it yet (enforced server-side in getExam
      // and startExam regardless of what the UI does with this status).
      const isScheduled = !submission && !isMissed && !!row.exam.startTime && row.exam.startTime.getTime() > now;
      allExamItems.push({
        id: row.exam.id, batchId: row.exam.batchId,
        title: row.exam.title, description: row.exam.description,
        maxScore: row.exam.maxScore, questionCount: questions.length,
        // A batch can teach several subjects at once ("Biology, Chemistry, Physics")
        // — the teacher picks ONE specific subject per exam at creation time
        // (stored in exams.category, see CreateExerciseModal.tsx), which is the
        // real answer here; batch.subject (the whole joined string) is only a
        // fallback for exams that predate that field ever being set.
        courseTitle: row.batch.name,
        subject: row.exam.category && row.exam.category !== 'General' ? row.exam.category : row.batch.subject,
        startTime: row.exam.startTime, endTime: row.exam.endTime,
        durationMinutes: row.exam.durationMinutes, category: row.exam.category,
        status: isDone ? 'COMPLETED' : isMissed ? 'MISSED' : isScheduled ? 'SCHEDULED' : 'AVAILABLE',
        submissionId: submission?.id || null, score: submission?.score || null
      });
    }

    const result = {
      success: true,
      exams: allExamItems
    };

    try {
      await setCache(cacheKey, result, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache student exams:', err);
    }

    return result;
  } catch (err: any) {
    console.error('List Student Exams Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      return error(401, err.message);
    }
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 2.6. Teacher Endpoint: List exams created for owned batches + courses.
export async function listTeacherExams({ headers}: any) {
  const authHeader = headers['authorization'];

  try {
    const teacher = await verifyToken(authHeader);
    if (!teacher.roles.includes('TEACHER') && !teacher.roles.includes('ADMIN')) {
      return error(403, 'Forbidden: Only teachers can view exam analytics.');
    }

    const cacheKey = `exams:teacher:${teacher.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached teacher exams:', err);
    }

    // Get exams from teacher's batches
    const teacherBatches = await db.select().from(batches)
      .where(eq(batches.teacherId, teacher.id));
    const batchIds = teacherBatches.map(b => b.id);



    // Get all exams where batchId is in teacher's batches
    const allExams = await db.select().from(exams).orderBy(desc(exams.createdAt));
    const teacherExams = allExams.filter(e => {
      if (e.batchId && batchIds.includes(e.batchId)) return true;
      return false;
    });

    if (teacherExams.length === 0) {
      const emptyResult = { success: true, exams: [] };
      try { await setCache(cacheKey, emptyResult, 300); } catch {}
      return emptyResult;
    }

    const allSubmissions = await db.select().from(submissions);

    const batchMap = new Map(teacherBatches.map(b => [b.id, b]));

    const result = {
      success: true,
      exams: teacherExams.map(exam => {
        const relatedSubs = allSubmissions.filter(s => s.examId === exam.id);
        const questions = parseQuestions(exam.questionsJsonb);
        const avgScore = relatedSubs.length
          ? Math.round(relatedSubs.reduce((sum, s) => sum + (s.score || 0), 0) / relatedSubs.length)
          : 0;

        const batch = exam.batchId ? batchMap.get(exam.batchId) : null;

        return {
          id: exam.id,
          batchId: exam.batchId,
          title: exam.title,
          description: exam.description,
          maxScore: exam.maxScore,
          questionCount: questions.length,
          courseTitle: batch ? batch.name : 'Unassigned',
          startTime: exam.startTime,
          endTime: exam.endTime,
          durationMinutes: exam.durationMinutes,
          category: exam.category,
          status: exam.status,
          submissionCount: relatedSubs.length,
          averageScore: avgScore
        };
      })
    };

    try { await setCache(cacheKey, result, 300); } catch {}
    return result;
  } catch (err: any) {
    console.error('List Teacher Exams Error:', err);
    if (err.message.startsWith('Unauthorized:')) return { success: false, error: err.message };
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// 2.7. Shared Endpoint: Get a single exam with role-appropriate answers.
export async function getExam({ params, headers}: any) {
  const authHeader = headers['authorization'];
  const { id: examId } = params;

  try {
    const user = await verifyToken(authHeader);

    const cacheKey = `exams:details:${examId}:${user.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached exam details:', err);
    }

    const examRows = await db.select({
      exam: exams,
      class: classes,
      batch: batches,
    })
      .from(exams)
      .leftJoin(classes, eq(exams.classId, classes.id))
      .leftJoin(batches, eq(exams.batchId, batches.id))
      .where(eq(exams.id, examId))
      .limit(1);

    if (examRows.length === 0) {
      return error(404, `Not Found: Exam with ID "${examId}" does not exist.`);
    }

    const row = examRows[0];
    const questions = await signQuestionImages(parseQuestions(row.exam.questionsJsonb));
    let isTeacherOwner = false;
    try {
      if (user.roles.includes('ADMIN')) {
        isTeacherOwner = true;
      } else if (user.roles.includes('TEACHER')) {
        // Check batch ownership
        if (row.exam.batchId) {
          const batchRow = await db.select({ teacherId: batches.teacherId }).from(batches)
            .where(eq(batches.id, row.exam.batchId)).limit(1);
          if (batchRow.length > 0 && batchRow[0].teacherId === user.id) isTeacherOwner = true;
        }
        const inClass = row.class ? row.class.teacherId === user.id : false;
        if (inClass) isTeacherOwner = true;
      }
    } catch {}

    let submission = null;
    if (user.roles.includes('STUDENT')) {
      if (!isTeacherOwner) {
        let hasAccess = false;
        if (row.exam.batchId) {
          const bm = await db.select().from(batchStudents)
            .where(and(eq(batchStudents.batchId, row.exam.batchId), eq(batchStudents.studentId, user.id)))
            .limit(1);
          if (bm.length > 0) hasAccess = true;
        }
        if (!hasAccess) {
          return error(403, 'Forbidden: You are not enrolled in the batch associated with this exam.');
        }
      }
      submission = await getStudentSubmission(examId, user.id);
      // Server-authoritative time-up check on every fetch — a student who
      // just sits on this page past their deadline must have their session
      // flipped to SUBMITTED (graded off whatever was last saved) the next
      // time they touch the API, not whenever they happen to click Submit.
      if (submission) submission = await autoFinalizeIfExpired(submission);

      // No submission on file means the student hasn't legitimately started
      // this exercise yet — in that case, don't leak title/questions/anything
      // for an unpublished exam or before its scheduled window opens, even
      // though they're enrolled and know the exam id. Once a submission
      // exists (started or graded), they already saw this content via a
      // legitimate startExam call, so it's safe to keep serving it back.
      if (!submission && !isTeacherOwner) {
        if (row.exam.status !== 'PUBLISHED') {
          return error(403, 'Forbidden: This exercise is not open yet.');
        }
        if (getExamWindowState(row.exam, Date.now()) === 'NOT_STARTED') {
          return error(403, 'Forbidden: This exercise has not opened yet.');
        }
      }
    } else if (!isTeacherOwner) {
      return error(403, 'Forbidden: You cannot view this exam.');
    }

    // Real enrolled-student count for the "Completion Rate" stat — the number
    // of students who could possibly submit this exam, not a guess.
    let enrolledCount = 0;
    if (row.exam.batchId) {
      const enrolledRows = await db.select({ cnt: count() }).from(batchStudents)
        .where(eq(batchStudents.batchId, row.exam.batchId));
      enrolledCount = Number(enrolledRows[0]?.cnt || 0);
    }

    const resultPayload = {
      success: true,
      exam: {
        id: row.exam.id,
        title: row.exam.title,
        batchId: row.exam.batchId,
        courseTitle: row.batch?.name || 'Unassigned Batch',
        batchName: row.batch?.name || null,
        subject: row.exam.category && row.exam.category !== 'General' ? row.exam.category : (row.batch?.subject || null),
        grade: row.batch?.grade || null,
        enrolledCount,
        createdAt: row.exam.createdAt,
        category: row.exam.category,
        durationMinutes: row.exam.durationMinutes,
        maxScore: row.exam.maxScore,
        status: row.exam.status,
        description: row.exam.description,
        questions: (!isTeacherOwner && user.roles.includes('STUDENT') && (!submission || !isTerminalStatus(submission.status))) ? withoutAnswers(questions) : questions,
        submission: submission ? {
          id: submission.id,
          status: submission.status,
          score: submission.score,
          answers: parseAnswers(submission.answersJsonb),
          feedback: submission.teacherFeedback,
          startedAt: submission.startedAt,
          submittedAt: submission.submittedAt,
          expiresAt: submission.expiresAt,
          strikes: submission.strikes,
          maxScore: row.exam.maxScore
        } : null
      }
    };

    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache exam details:', err);
    }
    return resultPayload;
  } catch (err: any) {
    console.error('Get Exam Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      return error(401, err.message);
    }
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 2.8. Shared Endpoint: Get one submission for result review.
export async function getSubmission({ params, headers}: any) {
  const authHeader = headers['authorization'];
  const { id: submissionId } = params;

  try {
    const user = await verifyToken(authHeader);

    const cacheKey = `exams:submission:${submissionId}:${user.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached exam submission:', err);
    }

    const rows = await db.select({
      submission: submissions,
      exam: exams,
      batch: batches,
      class: classes,
      student: users
    })
      .from(submissions)
      .innerJoin(exams, eq(submissions.examId, exams.id))
      .leftJoin(batches, eq(exams.batchId, batches.id))
      .leftJoin(classes, eq(exams.classId, classes.id))
      .innerJoin(users, eq(submissions.studentId, users.id))
      .where(eq(submissions.id, submissionId))
      .limit(1);

    if (rows.length === 0) {
      return error(404, `Not Found: Submission with ID "${submissionId}" does not exist.`);
    }

    const row = rows[0];
    const ownsStudentSubmission = user.roles.includes('STUDENT') && row.submission.studentId === user.id;
    let ownsCourse = false;
    if (user.roles.includes('ADMIN')) {
      ownsCourse = true;
    } else if (user.roles.includes('TEACHER')) {
      const inCourse = row.batch?.teacherId === user.id;
      const inClass = row.class ? row.class.teacherId === user.id : false;
      ownsCourse = inCourse || inClass;
    }

    if (!ownsStudentSubmission && !ownsCourse) {
      return error(403, 'Forbidden: You cannot view this submission.');
    }

    // Integrity log — visible to the owning teacher/admin so flagged behavior
    // (tab switches, devtools, fullscreen exits) is inspectable per attempt,
    // not just surfaced as a bare strike count.
    const cheatLogRows = ownsCourse
      ? await db.select().from(examCheatLogs)
          .where(eq(examCheatLogs.submissionId, row.submission.id))
          .orderBy(examCheatLogs.timestamp)
      : [];

    const submissionQuestions = await signQuestionImages(parseQuestions(row.exam.questionsJsonb));

    const resultPayload = {
      success: true,
      submission: {
        id: row.submission.id,
        examId: row.exam.id,
        title: row.exam.title,
        batchId: row.batch?.id || null,
        courseTitle: row.batch?.name || row.class?.title || 'Unassigned',
        studentName: row.student.fullName,
        score: row.submission.score,
        maxScore: row.exam.maxScore,
        status: row.submission.status,
        strikes: row.submission.strikes,
        startedAt: row.submission.startedAt,
        submittedAt: row.submission.submittedAt,
        answers: parseAnswers(row.submission.answersJsonb),
        questions: submissionQuestions,
        feedback: row.submission.teacherFeedback,
        cheatLogs: cheatLogRows.map((l) => ({
          eventType: l.eventType,
          details: l.details,
          timestamp: l.timestamp,
        })),
      }
    };

    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache exam submission:', err);
    }
    return resultPayload;
  } catch (err: any) {
    console.error('Get Submission Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      return error(401, err.message);
    }
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 2.9. Student Endpoint: Dashboard-friendly progress.
export async function getStudentProgress({ headers}: any) {
  const authHeader = headers['authorization'];

  try {
    const student = await verifyToken(authHeader);
    if (!student.roles.includes('STUDENT')) {
      return error(403, 'Forbidden: Only students can view their progress.');
    }

    const cacheKey = `exams:student:progress:${student.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached student progress:', err);
    }

    const enrolledClasses = await db.select({
      batch: batches
    })
      .from(batchStudents)
      .innerJoin(batches, eq(batchStudents.batchId, batches.id))
      .where(eq(batchStudents.studentId, student.id));

    const examRows = await db.select({
      submission: submissions,
      exam: exams,
      batch: batches
    })
      .from(submissions)
      .innerJoin(exams, eq(submissions.examId, exams.id))
      .innerJoin(batches, eq(exams.batchId, batches.id))
      .where(and(eq(submissions.studentId, student.id), inArray(submissions.status, ['SUBMITTED', 'COMPLETED'])));

    const deduplicatedExamRows = Array.from(examRows.reduce((map, row) => {
      const existing = map.get(row.exam.id);
      if (!existing || (row.submission.score || 0) > (existing.submission.score || 0)) {
        map.set(row.exam.id, row);
      }
      return map;
    }, new Map()).values()) as typeof examRows;

    const completedClasses = 0; // We don't have course completion status readily available yet
    const averageScore = deduplicatedExamRows.length
      ? Math.round(deduplicatedExamRows.reduce((sum, row) => sum + (row.submission.score || 0), 0) / deduplicatedExamRows.length)
      : 0;

    const resultPayload = {
      success: true,
      progress: {
        completedSessions: completedClasses,
        enrolledSessions: enrolledClasses.length,
        attempts: deduplicatedExamRows.length,
        averageScore,
        practiceStreak: Math.min(7, Math.max(1, deduplicatedExamRows.length || 1)),
        masteredTopics: Math.min(5, deduplicatedExamRows.filter((row) => (row.submission.score || 0) >= Math.round(row.exam.maxScore * 0.8)).length),
        recentAttempts: deduplicatedExamRows.map((row) => ({
          submissionId: row.submission.id,
          examId: row.exam.id,
          title: row.exam.title,
          classTitle: row.batch.name,
          subject: row.exam.category && row.exam.category !== 'General' ? row.exam.category : row.batch.subject,
          score: row.submission.score,
          maxScore: row.exam.maxScore,
          feedback: row.submission.teacherFeedback
        }))
      }
    };

    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache student progress:', err);
    }
    return resultPayload;
  } catch (err: any) {
    console.error('Get Student Progress Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      return error(401, err.message);
    }
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// 2.10. Teacher Endpoint: Student/submission overview.
export async function listTeacherSubmissions({ headers}: any) {
  const authHeader = headers['authorization'];

  try {
    const teacher = await verifyToken(authHeader);
    if (!teacher.roles.includes('TEACHER') && !teacher.roles.includes('ADMIN')) {
      return error(403, 'Forbidden: Only teachers can view submissions.');
    }

    const cacheKey = `exams:teacher:submissions:${teacher.id}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached teacher submissions:', err);
    }

    const teacherBatches = await db.select().from(batches).where(eq(batches.teacherId, teacher.id));
    const batchIds = teacherBatches.map(b => b.id);

    // An ADMIN legitimately owns zero batches of their own but must still see
    // every submission platform-wide (enforced in filteredRows below) — only
    // a real TEACHER with no batches at all short-circuits to empty here.
    if (batchIds.length === 0 && !teacher.roles.includes('ADMIN')) {
      const emptyResult = { success: true, submissions: [] };
      try {
        await setCache(cacheKey, emptyResult, 300);
      } catch {}
      return emptyResult;
    }

    const rows = await db.select({
      submission: submissions,
      exam: exams,
      batch: batches,
      class: classes,
      student: users
    })
      .from(submissions)
      .innerJoin(exams, eq(submissions.examId, exams.id))
      .leftJoin(batches, eq(exams.batchId, batches.id))
      .leftJoin(classes, eq(exams.classId, classes.id))
      .innerJoin(users, eq(submissions.studentId, users.id))
      .orderBy(desc(submissions.startedAt));

    const filteredRows = rows.filter(r => {
      if (r.batch && batchIds.includes(r.batch.id)) return true;
      if (r.class && r.class.teacherId === teacher.id) return true;
      if (teacher.roles.includes('ADMIN')) return true;
      return false;
    });

    const resultPayload = {
      success: true,
      submissions: Array.from(filteredRows.reduce((map, row) => {
        // Keyed by (examId, studentId), not studentId alone — a student who
        // submitted to two of this teacher's exams was previously collapsed
        // to a single row here, silently dropping one exam's submission from
        // the whole list (and from that exam's detail page, which filters
        // this same response client-side by examId).
        const key = `${row.exam.id}::${row.student.id}`;
        const current = map.get(key);

        const currentScore = current ? (current.score || 0) : 0;
        const newScore = row.submission.score || 0;

        // Pick the best submission
        if (!current) {
          map.set(key, row);
        } else if ((row.submission.status === 'SUBMITTED' || row.submission.status === 'COMPLETED') && current.submission.status === 'IN_PROGRESS') {
          map.set(key, row);
        } else if ((row.submission.status === 'SUBMITTED' || row.submission.status === 'COMPLETED') && (current.submission.status === 'SUBMITTED' || current.submission.status === 'COMPLETED')) {
          if (newScore > currentScore) {
            map.set(key, row);
          }
        }
        return map;
      }, new Map()).values()).map((row: any) => ({
        id: row.submission.id,
        examId: row.exam.id,
        batchId: row.batch?.id || null,
        studentId: row.student.id,
        studentName: row.student.fullName,
        title: row.exam.title,
        courseTitle: row.batch?.name || row.class?.title || 'Unassigned',
        score: row.submission.score,
        maxScore: row.exam.maxScore,
        feedback: row.submission.teacherFeedback,
        status: row.submission.status,
        strikes: row.submission.strikes || 0
      }))
    };

    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache teacher submissions:', err);
    }
    return resultPayload;
  } catch (err: any) {
    console.error('List Teacher Submissions Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      return error(401, err.message);
    }
    return error(500, `Internal Server Error: ${err.message}`);
  }
}

// Teacher Endpoint: exam details + this exam's submissions in one call — the
// exam-details page used to fetch the FULL teacher-wide submissions list just
// to filter it down to one examId client-side. Composes the two existing,
// separately-cached handlers instead of duplicating their query logic.
export async function getExamWithSubmissions(ctx: any) {
  const { id: examId } = ctx.params;
  const [examRes, submissionsRes]: any[] = await Promise.all([
    getExam(ctx),
    listTeacherSubmissions(ctx),
  ]);

  if (!examRes.success) return examRes;
  if (!submissionsRes.success) return submissionsRes;

  return {
    success: true,
    exam: examRes.exam,
    submissions: (submissionsRes.submissions || []).filter((s: any) => s.examId === examId),
  };
}

// 3. Parent Endpoint: Request child progress report
export async function getParentProgress({ params, headers}: any) {
  const { studentId } = params;
  const authHeader = headers['authorization'];

  try {
    const parent = await verifyToken(authHeader);
    if (!parent.roles.includes('PARENT')) {
      return error(403, 'Forbidden: Only parents can view child progress analytics.');
    }

    const cacheKey = `exams:parent:progress:${studentId}`;
    try {
      const cached = await getCache<any>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[Redis] Failed to fetch cached parent progress:', err);
    }

    // Verify parent-student relationship
    const parentStudentLinkRecords = await db.select()
      .from(parentStudentLink)
      .where(and(
        eq(parentStudentLink.parentId, parent.id),
        eq(parentStudentLink.studentId, studentId)
      ))
      .limit(1);

    if (parentStudentLinkRecords.length === 0) {
      return error(403, 'Forbidden: You do not have registered permissions to monitor this student.');
    }

    // 1. Calculate Attendance metrics:
    // Total classes completed in student's enrollment roster
    const studentEnrolledClasses = await db.select()
      .from(classEnrollments)
      .innerJoin(classes, eq(classEnrollments.classId, classes.id))
      .where(eq(classEnrollments.studentId, studentId));

    const totalClasses = studentEnrolledClasses.length;
    const completedClasses = studentEnrolledClasses.filter(c => c.classes.status === 'COMPLETED').length;

    const attendanceRatio = totalClasses > 0 
      ? `${completedClasses}/${totalClasses} sessions (${Math.round((completedClasses / totalClasses) * 100)}%)` 
      : '0/0 sessions (0%)';

    // 2. Fetch exam progress history — join through batches to also get a
    // subject label per exam. A batch can teach several subjects at once
    // ("Biology, Chemistry, Physics"); exams.category holds the ONE specific
    // subject the teacher actually picked for this exam (see
    // CreateExerciseModal.tsx), which is preferred below over the batch's
    // whole joined subject string — batches.subject is only a fallback for
    // exams that predate category being used this way.
    const examProgressHistoryRaw = await db.select({
      examId: exams.id,
      examTitle: exams.title,
      score: submissions.score,
      maxScore: exams.maxScore,
      teacherFeedback: submissions.teacherFeedback,
      category: exams.category,
      batchSubject: batches.subject,
      submittedAt: submissions.submittedAt,
      startedAt: submissions.startedAt,
      status: submissions.status,
      strikes: submissions.strikes,
    })
    .from(submissions)
    .innerJoin(exams, eq(submissions.examId, exams.id))
    .leftJoin(batches, eq(exams.batchId, batches.id))
    .where(eq(submissions.studentId, studentId))
    .orderBy(submissions.submittedAt);

    const examProgressHistory = examProgressHistoryRaw.map((row) => ({
      ...row,
      subject: row.category && row.category !== 'General' ? row.category : row.batchSubject,
    }));

    // 2b. Missed exams — published exams from batches this student belongs to
    // whose window has already closed with no submission at all on file.
    // Parents monitoring test performance should see these show up as gaps,
    // not just silently absent from the list.
    const now = Date.now();
    const studentBatchRows = await db.select({ batchId: batchStudents.batchId })
      .from(batchStudents)
      .where(eq(batchStudents.studentId, studentId));
    const studentBatchIds = studentBatchRows.map((r) => r.batchId);
    let missedCount = 0;
    if (studentBatchIds.length > 0) {
      const batchExamRows = await db.select({ id: exams.id, endTime: exams.endTime })
        .from(exams)
        .where(and(inArray(exams.batchId, studentBatchIds), eq(exams.status, 'PUBLISHED')));
      const submittedExamIds = new Set(examProgressHistory.map((e) => e.examId));
      missedCount = batchExamRows.filter((e) => e.endTime && e.endTime.getTime() < now && !submittedExamIds.has(e.id)).length;
    }

    // 2c. Integrity + timing summary — surfaced to parents same as the score
    // breakdown, since conduct during a test is as relevant to a parent as
    // the score itself.
    const gradedForTiming = examProgressHistory.filter((e) => e.status !== 'IN_PROGRESS' && e.startedAt && e.submittedAt);
    const averageTimeTakenMs = gradedForTiming.length > 0
      ? Math.round(gradedForTiming.reduce((sum, e) => sum + ((e.submittedAt as number) - (e.startedAt as number)), 0) / gradedForTiming.length)
      : null;
    const terminatedCount = examProgressHistory.filter((e) => e.status === 'TERMINATED').length;
    const flaggedAttemptsCount = examProgressHistory.filter((e) => (e.strikes || 0) > 0).length;
    const totalIntegrityStrikes = examProgressHistory.reduce((sum, e) => sum + (e.strikes || 0), 0);

    const statusBreakdown = {
      completed: examProgressHistory.filter((e) => e.status === 'SUBMITTED' || e.status === 'COMPLETED').length,
      terminated: terminatedCount,
      inProgress: examProgressHistory.filter((e) => e.status === 'IN_PROGRESS').length,
      missed: missedCount,
    };

    // 3. Subject-wise breakdown — average score % per subject, used to surface
    // a "strongest"/"weakest" subject the way a parent-facing report card would.
    // A multi-subject bundle's joined subject string ("Maths, Science") is kept
    // as its own bucket rather than split, since we don't know which exam maps
    // to which specific subject within the bundle.
    const bySubject = new Map<string, { totalPercent: number; count: number }>();
    for (const e of examProgressHistory) {
      if (e.maxScore <= 0 || e.score == null) continue;
      const key = e.subject || 'General';
      const percent = (e.score / e.maxScore) * 100;
      const bucket = bySubject.get(key) || { totalPercent: 0, count: 0 };
      bucket.totalPercent += percent;
      bucket.count += 1;
      bySubject.set(key, bucket);
    }
    const subjectBreakdown = Array.from(bySubject.entries()).map(([subject, b]) => ({
      subject,
      avgScorePercent: Math.round(b.totalPercent / b.count),
      examCount: b.count,
    })).sort((a, b) => b.avgScorePercent - a.avgScorePercent);

    const strongestSubject = subjectBreakdown.length > 0 ? subjectBreakdown[0] : null;
    const weakestSubject = subjectBreakdown.length > 1 ? subjectBreakdown[subjectBreakdown.length - 1] : null;

    const resultPayload = {
      success: true,
      studentId: studentId,
      analytics: {
        attendance: attendanceRatio,
        classesAttendedCount: completedClasses,
        classesTotalRegistered: totalClasses,
        exams: examProgressHistory,
        subjectBreakdown,
        strongestSubject,
        weakestSubject,
        statusBreakdown,
        averageTimeTakenMs,
        integrity: {
          flaggedAttemptsCount,
          terminatedCount,
          totalStrikes: totalIntegrityStrikes,
        },
      }
    };

    try {
      await setCache(cacheKey, resultPayload, 300);
    } catch (err) {
      console.warn('[Redis] Failed to cache parent progress:', err);
    }
    return resultPayload;
  } catch (err: any) {
    console.error('Get Parent Progress Error:', err);
    if (err.message.startsWith('Unauthorized:')) {
      return error(401, err.message);
    }
    return error(500, `Internal Server Error: ${err.message}`);
  }
}
