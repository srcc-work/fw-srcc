import { and, asc, count, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { db } from '../../shared/db';
import {
  attendanceRecords, batchChangeRequests, batches, bookIssues, bookRequests, classes, doubts, feeInstallments, feePlans,
  homeworkAssignments, homeworkSubmissions, receipts, studentRegistrations, students, studyBookings, teacherApplications, teacherLeaves, teachers, teachingPlans, users,
} from '../../shared/schema';
import { istDate, istInstant, route, todayIST } from './http';
import { leadCounts } from './leadControllers';

const DAY = 86_400_000;
const n = (rows: { n: number }[]) => Number(rows[0]?.n ?? 0);
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Everything the admin dashboard shows, in one request. Money comes from paid fee
 * installments and study room receipts, the same records the Finance pages use. */
export const getAdminDashboardStats = route(['ADMIN'], async () => {
  const now = new Date();
  const today = todayIST();
  const todayStart = istInstant(today);
  const from14 = new Date(todayStart.getTime() - 13 * DAY);
  const [y, m] = today.split('-').map(Number);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7));
  const from6m = istInstant(`${months[0]}-01`);
  const unpaid = and(eq(feePlans.status, 'ACTIVE'), inArray(feeInstallments.status, ['PENDING', 'DUE', 'OVERDUE', 'BLOCKED']));

  const [
    studentCount, teacherCount, batchRows, classRows, paidInstallments, roomReceipts, dueRows, latestFees, latestRoom,
    newDoubts, pendingLeaves, registrations, applications, bookReqs, seatReqs, lateBooks, moves, newEnquiries,
  ] = await Promise.all([
    db.select({ n: count() }).from(students).innerJoin(users, eq(users.id, students.id)).where(isNull(users.deletedAt)),
    db.select({ n: count() }).from(teachers).innerJoin(users, eq(users.id, teachers.id)).where(isNull(users.deletedAt)),
    db.select({ subject: batches.subject, isDeleted: batches.isDeleted }).from(batches),
    db.select({ scheduledFor: classes.scheduledFor, status: classes.status }).from(classes).where(gte(classes.scheduledFor, from14)),
    db.select({ amount: feeInstallments.amount, paidAt: feeInstallments.paidAt }).from(feeInstallments)
      .where(and(eq(feeInstallments.status, 'PAID'), gte(feeInstallments.paidAt, from6m))),
    db.select({ amount: receipts.amount, paidAt: receipts.issuedAt }).from(receipts).where(and(eq(receipts.kind, 'STUDY_ROOM'), gte(receipts.issuedAt, from6m))),
    db.select({ amount: feeInstallments.amount, dueDate: feeInstallments.dueDate }).from(feeInstallments).innerJoin(feePlans, eq(feePlans.id, feeInstallments.feePlanId)).where(unpaid),
    db.select({ id: feeInstallments.id, amount: feeInstallments.amount, date: feeInstallments.paidAt, studentName: users.fullName, detail: batches.name })
      .from(feeInstallments).innerJoin(feePlans, eq(feePlans.id, feeInstallments.feePlanId)).innerJoin(users, eq(users.id, feePlans.studentId))
      .leftJoin(batches, eq(batches.id, feePlans.batchId)).where(and(eq(feeInstallments.status, 'PAID'), sql`${feeInstallments.paidAt} is not null`)).orderBy(desc(feeInstallments.paidAt)).limit(6),
    db.select({ id: receipts.id, amount: receipts.amount, date: receipts.issuedAt, studentName: receipts.payerName }).from(receipts)
      .where(eq(receipts.kind, 'STUDY_ROOM')).orderBy(desc(receipts.issuedAt)).limit(6),
    db.select({ n: count() }).from(doubts).where(eq(doubts.status, 'NEW')),
    db.select({ n: count() }).from(teacherLeaves).where(eq(teacherLeaves.status, 'PENDING')),
    db.select({ n: count() }).from(studentRegistrations).where(eq(studentRegistrations.status, 'PENDING_APPROVAL')),
    db.select({ n: count() }).from(teacherApplications).where(eq(teacherApplications.status, 'PENDING')),
    db.select({ n: count() }).from(bookRequests).where(eq(bookRequests.status, 'PENDING')),
    db.select({ n: count() }).from(studyBookings).where(eq(studyBookings.status, 'REQUESTED')),
    db.select({ n: count() }).from(bookIssues).where(and(isNull(bookIssues.returnedAt), lt(bookIssues.dueAt, now))),
    db.select({ n: count() }).from(batchChangeRequests).where(eq(batchChangeRequests.status, 'PENDING')),
    leadCounts(),
  ]);

  const money = [...paidInstallments, ...roomReceipts].map((p) => ({ amount: p.amount, day: istDate(p.paidAt!) }));
  const total = (rows: { amount: number }[]) => rows.reduce((sum, r) => sum + r.amount, 0);
  const revenueTrend = months.map((month) => ({
    month: new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }),
    Revenue: total(money.filter((p) => p.day.startsWith(month))),
  }));

  const days = Array.from({ length: 14 }, (_, i) => istDate(new Date(from14.getTime() + i * DAY)));
  const past = classRows.map((c) => ({ day: istDate(c.scheduledFor), done: c.status === 'COMPLETED' }));
  const classesTrend = days.map((day) => ({
    date: dayLabel(day), Classes: past.filter((c) => c.day === day).length, Completed: past.filter((c) => c.day === day && c.done).length,
  }));

  const live = batchRows.filter((b) => !b.isDeleted);
  const bySubject = new Map<string, number>();
  for (const b of live) for (const subject of new Set(b.subject.split(',').map((s) => s.trim()).filter(Boolean))) bySubject.set(subject, (bySubject.get(subject) ?? 0) + 1);

  const overdue = dueRows.filter((d) => d.dueDate < now);
  const weekEnd = new Date(now.getTime() + 7 * DAY);
  return {
    stats: {
      totalStudents: n(studentCount), totalTeachers: n(teacherCount), activeBatches: live.length,
      classesToday: past.filter((c) => c.day === today).length,
      upcomingClasses: classRows.filter((c) => c.scheduledFor >= now && c.scheduledFor <= weekEnd).length,
      completedRecently: past.filter((c) => c.done && c.day <= today).length,
      totalRevenue: total(money), revenueThisMonth: total(money.filter((p) => p.day.startsWith(today.slice(0, 7)))), revenueToday: total(money.filter((p) => p.day === today)),
      pendingRevenue: total(dueRows), overdueAmount: total(overdue),
    },
    attention: {
      registrations: n(registrations), overdueFees: overdue.length, doubts: n(newDoubts), leaves: n(pendingLeaves),
      applications: n(applications), bookRequests: n(bookReqs), seatRequests: n(seatReqs), overdueBooks: n(lateBooks), batchChanges: n(moves), enquiries: newEnquiries.newLeads, followUps: newEnquiries.followUpsDue,
    },
    classesTrend, revenueTrend,
    batchesBySubject: [...bySubject].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, value]) => ({ name, value })),
    recentFeeCollections: [...latestFees, ...latestRoom.map((r) => ({ ...r, detail: 'Study room' }))]
      .sort((a, b) => b.date!.getTime() - a.date!.getTime()).slice(0, 6),
  };
});

/** What is waiting for this teacher. The dashboard's class lists come from its own endpoint. */
export const getTeacherAttention = route(['TEACHER'], async ({ user }) => {
  const now = new Date();
  const today = todayIST();
  const [newDoubts, homework, unmarked, plans] = await Promise.all([
    db.select({ n: count() }).from(doubts).where(and(eq(doubts.teacherId, user.id), inArray(doubts.status, ['NEW', 'IN_PROGRESS']))),
    db.select({ n: count() }).from(homeworkSubmissions).innerJoin(homeworkAssignments, eq(homeworkAssignments.id, homeworkSubmissions.homeworkId))
      .where(and(eq(homeworkAssignments.teacherId, user.id), isNull(homeworkSubmissions.gradedAt))),
    db.select({ n: count() }).from(classes).where(and(
      eq(classes.teacherId, user.id), gte(classes.scheduledFor, new Date(now.getTime() - 14 * DAY)), lt(classes.scheduledFor, now),
      sql`not exists (select 1 from ${attendanceRecords} where ${attendanceRecords.classId} = ${classes.id})`,
    )),
    db.select({ id: teachingPlans.id, title: teachingPlans.title, scope: teachingPlans.scope, status: teachingPlans.status, endDate: teachingPlans.endDate, batchName: batches.name })
      .from(teachingPlans).innerJoin(batches, eq(batches.id, teachingPlans.batchId))
      .where(and(eq(teachingPlans.teacherId, user.id), sql`${teachingPlans.startDate} <= ${today}`, sql`${teachingPlans.status} <> 'DONE'`)).orderBy(asc(teachingPlans.endDate)).limit(5),
  ]);
  return { attention: { doubts: n(newDoubts), toGrade: n(homework), attendance: n(unmarked) }, plans };
});
