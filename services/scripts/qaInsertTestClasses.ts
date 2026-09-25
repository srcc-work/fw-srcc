import { db } from '../shared/db';
import { classes, timetables, classEnrollments } from '../shared/schema';

const STUDENT_ID = '5a0eed90-4801-48c9-9762-bc70eefcd69f';
const ACCOUNTS_BATCH = '52b27f9a-30db-4314-a602-9e62ea8d1daa'; // blocked
const ACCOUNTS_TEACHER = '60109e9b-a831-4a48-b693-6cda3202ae61';
const ECON_BATCH = 'bcc2252a-7ffc-4cd0-9126-88b4168b74a4'; // unblocked (COMPLETED plan)
const ECON_TEACHER = '26e003c5-0f33-4160-99e5-b369670169fb';

async function makeClass(batchId: string, teacherId: string, title: string) {
  const now = new Date();
  const scheduledFor = new Date(now.getTime() - 2 * 60000); // 2 min ago, within join window
  const [cls] = await db.insert(classes).values({
    batchId,
    teacherId,
    title,
    scheduledFor,
    duration: 60,
    status: 'APPROVED',
    recordingEnabled: false,
    whiteboardMode: 'whiteboard',
  }).returning();

  await db.insert(timetables).values({
    batchId,
    scheduledDate: scheduledFor,
    dayOfWeek: now.toLocaleDateString('en-US', { weekday: 'long' }),
    startTime: '00:00',
    endTime: '01:00',
    status: 'UPCOMING',
    allocatedDurationMinutes: 60,
    classId: cls.id,
  });

  await db.insert(classEnrollments).values({
    classId: cls.id,
    studentId: STUDENT_ID,
  });

  console.log(title, cls.id);
}

async function main() {
  await makeClass(ECON_BATCH, ECON_TEACHER, 'QA E2E - Economics (unblocked)');
  await makeClass(ACCOUNTS_BATCH, ACCOUNTS_TEACHER, 'QA E2E - Accounts (blocked)');
  process.exit(0);
}
main();
