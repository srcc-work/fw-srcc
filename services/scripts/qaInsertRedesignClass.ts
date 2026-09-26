import { db } from '../shared/db';
import { classes, timetables, classEnrollments } from '../shared/schema';

const STUDENT_ID = '5a0eed90-4801-48c9-9762-bc70eefcd69f';
const ECON_BATCH = 'bcc2252a-7ffc-4cd0-9126-88b4168b74a4';
const ECON_TEACHER = '26e003c5-0f33-4160-99e5-b369670169fb';

async function main() {
  const now = new Date();
  const scheduledFor = new Date(now.getTime() - 2 * 60000);
  const [cls] = await db.insert(classes).values({
    batchId: ECON_BATCH,
    teacherId: ECON_TEACHER,
    title: 'QA Redesign - Economics',
    scheduledFor,
    duration: 90,
    status: 'APPROVED',
    recordingEnabled: false,
    whiteboardMode: 'whiteboard',
  }).returning();
  await db.insert(timetables).values({
    batchId: ECON_BATCH,
    scheduledDate: scheduledFor,
    dayOfWeek: now.toLocaleDateString('en-US', { weekday: 'long' }),
    startTime: '00:00',
    endTime: '23:59',
    status: 'UPCOMING',
    allocatedDurationMinutes: 90,
    classId: cls.id,
  });
  await db.insert(classEnrollments).values({ classId: cls.id, studentId: STUDENT_ID });
  console.log(cls.id);
  process.exit(0);
}
main();
