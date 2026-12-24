import { Elysia, t } from 'elysia';
import { cors } from '@elysiajs/cors';
import { announceWrites } from '../../shared/liveSync';
import {
  generateExamImageUploadUrl,
  createExam,
  startExam,
  submitExam,
  listStudentExams,
  listTeacherExams,
  getExam,
  getExamWithSubmissions,
  getSubmission,
  getStudentProgress,
  listTeacherSubmissions,
  updateExam,
  deleteExam,
  logCheatAttempt,
  saveExamProgress
} from './controllers';
import { questionBank } from './question-bank';
import { generateQuestions } from './question-generator';
import { getStudentPollInsights } from './poll-insights-controllers';
import { workerData } from 'worker_threads';
import { db } from '../../shared/db';
import { exams } from '../../shared/schema';
import { and, eq, lte, gte } from 'drizzle-orm';
import { createBulkNotifications } from '../../shared/notificationHelper';
import { createMaintenanceGuard } from '../../shared/maintenanceGuard';

const port = workerData?.port || process.env.PORT || 3004;

if (!process.env.DATABASE_URL) throw new Error('Startup error: DATABASE_URL is missing.');
if (!process.env.SUPABASE_JWT_SECRET) throw new Error('Startup error: SUPABASE_JWT_SECRET is missing.');

// Elysia drops fields that are not listed here, so create and edit share one list.
const questionSchema = t.Object({
  qId: t.Numeric(),
  type: t.Optional(t.String()),
  text: t.Optional(t.String()),
  options: t.Array(t.String()),
  correctAnswer: t.String(),
  imageUrl: t.Optional(t.String()),
  points: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  difficulty: t.Optional(t.Union([t.Literal('EASY'), t.Literal('MEDIUM'), t.Literal('HARD')])),
  topic: t.Optional(t.String({ maxLength: 120 })),
  explanation: t.Optional(t.String({ maxLength: 2000 })),
});

const app = new Elysia()
  .use(cors())
  .onAfterHandle(announceWrites)
  .onBeforeHandle(createMaintenanceGuard(['/health']))
  .onError(({ code, error, set }: any) => {
    if (code === 'NOT_FOUND') {
      set.status = 404;
      return { success: false, error: 'Not Found' };
    }
    console.error(`Error (${code}):`, error);
    if (code === 'VALIDATION') {
      set.status = 400;
      return { success: false, error: 'Validation Error', details: error.validator };
    }
    return { success: false, error: error.message };
  })
  .post('/teacher/exams/upload-image-url', generateExamImageUploadUrl, {
    body: t.Object({
      fileName: t.String()
    })
  })
  .post('/teacher/exams/create', createExam, {
    body: t.Object({
      batchId: t.Optional(t.String({ format: 'uuid' })),
      classId: t.Optional(t.String({ format: 'uuid' })),
      title: t.String({ minLength: 2 }),
      description: t.Optional(t.String()),
      maxScore: t.Numeric({ minimum: 1 }),
      startTime: t.Optional(t.String()),
      endTime: t.Optional(t.String()),
      durationMinutes: t.Optional(t.Numeric()),
      category: t.Optional(t.String()),
      status: t.Optional(t.String()),
      questions: t.Array(questionSchema)
    })
  })
  .get('/teacher/exams/question-bank', questionBank)
  .post('/teacher/exams/generate-questions', generateQuestions, { body: t.Object({ file: t.Optional(t.File({ maxSize: '15m' })), text: t.Optional(t.String()), mode: t.Optional(t.String()), easy: t.Optional(t.Numeric()), medium: t.Optional(t.Numeric()), hard: t.Optional(t.Numeric()) }) })
  .put('/teacher/exams/:id', updateExam, {
    body: t.Object({
      title: t.Optional(t.String({ minLength: 2 })),
      description: t.Optional(t.String()),
      maxScore: t.Optional(t.Numeric({ minimum: 1 })),
      startTime: t.Optional(t.String()),
      endTime: t.Optional(t.String()),
      durationMinutes: t.Optional(t.Numeric()),
      category: t.Optional(t.String()),
      status: t.Optional(t.String()),
      questions: t.Optional(t.Array(questionSchema))
    })
  })
  .delete('/teacher/exams/:id', deleteExam)
  .post('/student/exams/cheat-log', logCheatAttempt, {
    body: t.Object({
      examId: t.String({ format: 'uuid' }),
      eventType: t.String(),
      details: t.Optional(t.String()),
      timestamp: t.Optional(t.Integer())
    })
  })
  .post('/student/exams/:id/start', startExam)
  .post('/student/exams/:id/submit', submitExam, {
    body: t.Object({
      answers: t.Array(t.Object({
        qId: t.Numeric(),
        answer: t.String()
      }))
    })
  })
  .post('/student/exams/:id/progress', saveExamProgress, {
    body: t.Object({
      answers: t.Array(t.Object({
        qId: t.Numeric(),
        answer: t.String()
      }))
    })
  })
  .get('/student/exams', listStudentExams)
  .get('/student/progress', getStudentProgress)
  .get('/teacher/exams', listTeacherExams)
  .get('/teacher/submissions', listTeacherSubmissions)
  .get('/exams/:id', getExam)
  .get('/teacher/exams/:id/details', getExamWithSubmissions)
  .get('/submissions/:id', getSubmission)
  .get('/student/poll-insights', getStudentPollInsights)
  .get('/', () => ({ status: 'ok', service: 'exam-service' }))
  .get('/health', () => ({ status: 'ok', service: 'exam-service' }));

app.listen({
  port: Number(port),
  hostname: '0.0.0.0'
}, () => {
  console.log(`Test & Examination Service is running on http://${app.server?.hostname}:${app.server?.port}`);
});

// --- Automated Notification Intervals ---

// 1. Exam Ending Soon Checker (Runs every 10 mins)
setInterval(async () => {
  try {
    const now = new Date();
    const thirtyMinsFromNow = new Date(now.getTime() + 30 * 60000);
    
    // Find PUBLISHED exams ending in next 30 mins
    const endingExams = await db.select().from(exams)
      .where(and(
        lte(exams.endTime, thirtyMinsFromNow),
        gte(exams.endTime, now),
        eq(exams.status, 'PUBLISHED')
      ));

    for (const exam of endingExams) {
      let studentIds: string[] = [];

      // Batch-based exams
      if (exam.batchId) {
        const { batchStudents } = await import('../../shared/schema');
        const rows = await db.select({ studentId: batchStudents.studentId })
          .from(batchStudents).where(eq(batchStudents.batchId, exam.batchId));
        studentIds = rows.map(r => r.studentId);
      }
      
      if (studentIds.length > 0) {
        await createBulkNotifications(studentIds, {
          category: 'EXAM',
          type: 'EXAM_ENDING_SOON',
          title: 'Exercise Ending Soon',
          message: `"${exam.title}" will close in less than 30 minutes. Make sure to submit your answers!`,
          metadata: { examId: exam.id, batchId: exam.batchId }
        });
      }
    }
  } catch (err) {
    console.error('[Cron] Error checking ending exams:', err);
  }
}, 10 * 60 * 1000);
