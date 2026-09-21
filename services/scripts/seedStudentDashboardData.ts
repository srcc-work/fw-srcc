// One-off: populate a realistic academic picture behind the seeded STUDENT
// account (see seedStudentUser.ts) so the class-frontend dashboard/batches/
// exercises/recordings/profile pages show real API data instead of empty
// states. Creates 2 teachers, 1 cohort ("Achiever XI"), 3 subject-slot
// batches under it (Accounts/Business Studies/Economics), enrolls the
// student in all 3, generates 3 weeks of classes (past = COMPLETED with
// attendance sessions, today = live, next 2 weeks = SCHEDULED), 2 exams per
// subject (1 submitted+scored, 1 still pending), and payments (2 paid, 1
// pending) so the Fees widget has a real due amount.
//
// Idempotent at the cohort level: if "Achiever XI" already exists, the
// script assumes it already seeded everything and exits without touching
// data (delete the cohort's batches manually first to force a full reseed).
import { db } from '../shared/db';
import {
  users, students, teachers, cohorts, batches, batchStudents,
  classes, timetables, exams, submissions, payments, classParticipantSessions,
} from '../shared/schema';
import { eq, and } from 'drizzle-orm';

const STUDENT_EMAIL = process.env.SEED_STUDENT_EMAIL || 'student@srcc.example';
const COHORT_NAME = 'Achiever XI';

const SUBJECT_SLOTS = [
  { subject: 'Accounts', teacherEmail: 'teacher1@srcc.example', teacherName: 'Priya Sharma', day: 'monday', from: '16:00', to: '17:00' },
  { subject: 'Business Studies', teacherEmail: 'teacher2@srcc.example', teacherName: 'Rahul Verma', day: 'wednesday', from: '17:00', to: '18:00' },
  { subject: 'Economics', teacherEmail: 'teacher2@srcc.example', teacherName: 'Rahul Verma', day: 'friday', from: '16:30', to: '17:30' },
];

async function findOrCreateTeacher(email: string, fullName: string) {
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing[0]) {
    await db.insert(teachers).values({ id: existing[0].id, verified: true }).onConflictDoNothing();
    return existing[0].id;
  }
  const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      password: crypto.randomUUID(),
      email_confirm: true,
      user_metadata: { full_name: fullName, role: 'TEACHER' },
    }),
  });
  const authUser = await res.json();
  if (!res.ok) throw new Error(`GoTrue createUser failed for ${email}: ${authUser.msg || JSON.stringify(authUser)}`);
  await db.insert(users).values({ id: authUser.id, email, fullName });
  await db.insert(teachers).values({ id: authUser.id, verified: true, subjectsTaught: JSON.stringify([]) });
  return authUser.id as string;
}

function questionBank(subject: string) {
  return JSON.stringify([
    { id: 'q1', type: 'MCQ', text: `${subject}: which of the following is correct?`, options: ['Option A', 'Option B', 'Option C', 'Option D'], correctAnswer: 'Option A' },
    { id: 'q2', type: 'TRUE_FALSE', text: `${subject}: this statement is true.`, options: ['True', 'False'], correctAnswer: 'True' },
    { id: 'q3', type: 'MCQ', text: `${subject}: pick the best answer.`, options: ['Option A', 'Option B', 'Option C', 'Option D'], correctAnswer: 'Option C' },
  ]);
}

async function main() {
  const studentRow = await db.select().from(users).where(eq(users.email, STUDENT_EMAIL)).limit(1);
  if (!studentRow[0]) {
    throw new Error(`No user found for ${STUDENT_EMAIL} - run seedStudentUser.ts first.`);
  }
  const studentId = studentRow[0].id;
  await db.insert(students).values({ id: studentId }).onConflictDoNothing();

  const existingBatch = await db.select().from(batches).where(eq(batches.name, `${COHORT_NAME} - A (${SUBJECT_SLOTS[0].subject})`)).limit(1);
  if (existingBatch[0]) {
    console.log(`Batch "${existingBatch[0].name}" already exists - assuming already seeded, doing nothing.`);
    return;
  }

  const existingCohort = await db.select().from(cohorts).where(eq(cohorts.name, COHORT_NAME)).limit(1);
  const cohort = existingCohort[0] || (await db.insert(cohorts).values({
    name: COHORT_NAME,
    grade: 'XI',
    subjects: JSON.stringify(SUBJECT_SLOTS.map((s) => s.subject)),
    fee: 18000,
    description: 'Commerce + Applied Maths track, XI',
  }).returning())[0];

  const teacherIdByEmail = new Map<string, string>();
  for (const slot of SUBJECT_SLOTS) {
    if (!teacherIdByEmail.has(slot.teacherEmail)) {
      teacherIdByEmail.set(slot.teacherEmail, await findOrCreateTeacher(slot.teacherEmail, slot.teacherName));
    }
  }

  const dayMap: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const now = new Date();

  for (const [i, slot] of SUBJECT_SLOTS.entries()) {
    const teacherId = teacherIdByEmail.get(slot.teacherEmail)!;

    const [batch] = await db.insert(batches).values({
      teacherId,
      cohortId: cohort.id,
      sectionName: 'A',
      subject: slot.subject,
      grade: 'XI',
      name: `${COHORT_NAME} - A (${slot.subject})`,
      description: `${slot.subject} for ${COHORT_NAME}, Section A`,
      availability: JSON.stringify({ [slot.day]: { enabled: true, slots: [{ from: slot.from, to: slot.to, subject: slot.subject, teacherId }] } }),
      maxStudents: 20,
      startDate: new Date(now.getTime() - 21 * 24 * 60 * 60 * 1000),
    }).returning();

    await db.insert(batchStudents).values({ batchId: batch.id, studentId }).onConflictDoNothing();

    // Payments: first two subjects paid, third left pending so the Fees
    // widget on the dashboard has a real non-zero "due" amount to show.
    const isPending = i === SUBJECT_SLOTS.length - 1;
    await db.insert(payments).values({
      batchId: batch.id,
      studentId,
      amount: 6000,
      status: isPending ? 'pending' : 'paid',
      paidAt: isPending ? null : new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
    }).onConflictDoNothing();

    // Classes: 3 completed weekly occurrences in the past, one "live now"
    // today (backdated 10 min so getClassStatus reads CURRENT), 2 upcoming.
    const targetDay = dayMap[slot.day];
    const [fromH, fromM] = slot.from.split(':').map(Number);
    const [toH, toM] = slot.to.split(':').map(Number);
    const durationMinutes = (toH * 60 + toM) - (fromH * 60 + fromM);

    const occurrences: { date: Date; status: 'COMPLETED' | 'APPROVED'; live?: boolean }[] = [];
    for (let w = -3; w <= 2; w++) {
      const d = new Date(now);
      d.setDate(d.getDate() + ((targetDay - now.getDay() + 7) % 7) + w * 7);
      d.setHours(fromH, fromM, 0, 0);
      if (w < 0) occurrences.push({ date: d, status: 'COMPLETED' });
      else if (w === 0 && d <= now) occurrences.push({ date: d, status: 'APPROVED', live: true });
      else occurrences.push({ date: d, status: 'APPROVED' });
    }

    for (const occ of occurrences) {
      const scheduledFor = occ.live ? new Date(now.getTime() - 10 * 60 * 1000) : occ.date;
      const recordingStartedAt = occ.status === 'COMPLETED' ? scheduledFor.getTime() : null;
      const endedAt = occ.status === 'COMPLETED' ? new Date(scheduledFor.getTime() + durationMinutes * 60 * 1000) : null;

      const [cls] = await db.insert(classes).values({
        batchId: batch.id,
        teacherId,
        teacherName: slot.teacherName,
        title: `${batch.name} - ${slot.day.charAt(0).toUpperCase() + slot.day.slice(1)} Class`,
        scheduledFor,
        duration: durationMinutes,
        status: occ.status,
        recordingStartedAt,
        endedAt,
      }).returning();

      await db.insert(timetables).values({
        batchId: batch.id,
        scheduledDate: scheduledFor,
        dayOfWeek: slot.day,
        startTime: slot.from,
        endTime: slot.to,
        allocatedDurationMinutes: durationMinutes,
        classId: cls.id,
        status: occ.status === 'COMPLETED' ? 'COMPLETED' : 'UPCOMING',
      });

      // Attendance: a real join/leave session per completed class so
      // /student/attendance-summary has genuine data, not "-".
      if (occ.status === 'COMPLETED') {
        const attendedFraction = 0.85 + (Math.random() * 0.15); // 85-100%
        const joinedAt = scheduledFor.getTime();
        const leftAt = joinedAt + Math.round(durationMinutes * 60 * 1000 * attendedFraction);
        await db.insert(classParticipantSessions).values({
          classId: cls.id,
          userId: studentId,
          role: 'student',
          joinedAt,
          leftAt,
          durationSeconds: Math.round((leftAt - joinedAt) / 1000),
        });
      }
    }

    // Exams: one graded/submitted, one still pending (published, no submission).
    const [examDone] = await db.insert(exams).values({
      batchId: batch.id,
      title: `${slot.subject} - Unit Test 1`,
      description: `Chapter 1-3 assessment for ${slot.subject}`,
      maxScore: 100,
      status: 'PUBLISHED',
      category: slot.subject,
      questionsJsonb: questionBank(slot.subject),
      durationMinutes: 45,
    }).returning();

    const score = 70 + Math.floor(Math.random() * 26); // 70-95
    const submittedAt = now.getTime() - (5 + i) * 24 * 60 * 60 * 1000;
    await db.insert(submissions).values({
      examId: examDone.id,
      studentId,
      status: 'SUBMITTED',
      answersJsonb: '[]',
      score,
      startedAt: submittedAt - 40 * 60 * 1000,
      submittedAt,
    });

    await db.insert(exams).values({
      batchId: batch.id,
      title: `${slot.subject} - Unit Test 2`,
      description: `Chapter 4-6 assessment for ${slot.subject}`,
      maxScore: 100,
      status: 'PUBLISHED',
      category: slot.subject,
      questionsJsonb: questionBank(slot.subject),
      durationMinutes: 45,
    });
  }

  console.log('Seeded dashboard data:');
  console.log(`  student:  ${STUDENT_EMAIL}`);
  console.log(`  cohort:   ${COHORT_NAME}`);
  console.log(`  batches:  ${SUBJECT_SLOTS.map((s) => s.subject).join(', ')}`);
  console.log(`  teachers: ${SUBJECT_SLOTS.map((s) => s.teacherName).filter((v, i2, a) => a.indexOf(v) === i2).join(', ')}`);
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
