// QA helper for the payroll spec: `bun run scripts/qaPayrollSeed.ts seed|clean`.
// seed  - 3 COMPLETED classes for teacher2 in 2026-06, SALARIED profile for teacher1.
// clean - removes everything seed created plus any payroll run for 2026-06.
import { db } from '../shared/db';
import { classes, payrollRuns, teacherPayProfiles } from '../shared/schema';
import { eq, like, inArray } from 'drizzle-orm';

const TEACHER2 = '26e003c5-0f33-4160-99e5-b369670169fb';
const TEACHER1 = 'efbd41ad-b44c-4fbf-865e-a61468e8fb00';
const ECON_BATCH = 'bcc2252a-7ffc-4cd0-9126-88b4168b74a4';
const PERIOD = '2026-06';

const mode = process.argv[2];
if (mode === 'seed') {
  for (const day of [3, 10, 17]) {
    await db.insert(classes).values({
      batchId: ECON_BATCH, teacherId: TEACHER2, title: `QA PAYROLL class ${day}`,
      scheduledFor: new Date(`2026-06-${String(day).padStart(2, '0')}T05:00:00Z`),
      duration: 60, status: 'COMPLETED', recordingEnabled: false, whiteboardMode: 'whiteboard',
    });
  }
  await db.insert(teacherPayProfiles).values({ teacherId: TEACHER1, payType: 'SALARIED', baseSalary: 20000 })
    .onConflictDoUpdate({ target: teacherPayProfiles.teacherId, set: { payType: 'SALARIED', baseSalary: 20000 } });
  console.log('seeded');
} else if (mode === 'clean') {
  await db.delete(payrollRuns).where(eq(payrollRuns.period, PERIOD));
  await db.delete(classes).where(like(classes.title, 'QA PAYROLL class%'));
  await db.delete(teacherPayProfiles).where(inArray(teacherPayProfiles.teacherId, [TEACHER1, TEACHER2]));
  console.log('cleaned');
} else console.log('usage: seed|clean');
process.exit(0);
