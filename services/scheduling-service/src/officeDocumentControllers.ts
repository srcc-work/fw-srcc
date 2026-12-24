import { and, asc, desc, eq, isNull, ne } from 'drizzle-orm';
import { db } from '../../shared/db';
import { batchStudents, batches, bookIssues, cohorts, feeInstallments, feePlans, officeDocuments, studyBookings, teachers, users, students, type OfficeDocumentContent } from '../../shared/schema';
import { loadStudentProfile } from './admission';
import { HttpError, isoDate, istDate, oneOf, requiredText, route, text } from './http';

/** What each document is about. `VISITOR` needs no account. */
const DOCUMENT_KINDS = {
  BONAFIDE: 'STUDENT', ADMISSION: 'STUDENT', FEE_STATEMENT: 'STUDENT', NO_DUES: 'STUDENT', CHARACTER: 'STUDENT', LEAVING: 'STUDENT',
  EXPERIENCE: 'TEACHER', GATE_PASS: 'VISITOR',
} as const;
type Kind = keyof typeof DOCUMENT_KINDS;

const documentNumber = (seq: number) => `DOC-${String(seq).padStart(5, '0')}`;
const day = (d: string | Date) => new Date(typeof d === 'string' ? `${d}T00:00:00Z` : `${istDate(d)}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const optionalDate = (v: unknown, label: string) => (v ? isoDate(v, label) : null);

async function loadStudent(id: string) {
  const [person] = await db.select({ id: users.id, name: users.fullName }).from(students)
    .innerJoin(users, eq(users.id, students.id)).where(and(eq(students.id, id), isNull(users.deletedAt))).limit(1);
  if (!person) throw new HttpError(404, 'Student not found.');
  const [profile, classRows] = await Promise.all([
    loadStudentProfile(id),
    db.selectDistinct({ name: cohorts.name, section: batches.sectionName }).from(batchStudents).innerJoin(batches, eq(batches.id, batchStudents.batchId))
      .innerJoin(cohorts, eq(cohorts.id, batches.cohortId)).where(and(eq(batchStudents.studentId, id), eq(batches.isDeleted, false))),
  ]);
  const className = classRows.map((c) => [c.name, c.section].filter(Boolean).join(' ')).join(', ');
  const rows: [string, string][] = ([
    ['Name', person.name], ['Admission number', profile?.admissionNumber], ['Date of birth', profile?.dateOfBirth && day(profile.dateOfBirth)],
    ["Father's name", profile?.fatherName], ["Mother's name", profile?.motherName], ['Class', className], ['Session', profile?.sessionName],
  ] as [string, string | null | undefined][]).filter((r): r is [string, string] => !!r[1]);
  return { ...person, admittedOn: profile ? istDate(profile.createdAt) : null, sessionName: profile?.sessionName, className, rows };
}

const installmentsOf = (studentId: string) => db.select({ i: feeInstallments, batch: batches.name }).from(feeInstallments)
  .innerJoin(feePlans, eq(feePlans.id, feeInstallments.feePlanId)).innerJoin(batches, eq(batches.id, feePlans.batchId))
  .where(and(eq(feePlans.studentId, studentId), ne(feePlans.status, 'CANCELLED'))).orderBy(asc(feeInstallments.dueDate));

/** Everything a student could still owe. A no-dues certificate must not be issued over any of it. */
async function duesOf(studentId: string): Promise<string[]> {
  const [fees, books, seats] = await Promise.all([
    installmentsOf(studentId),
    db.select({ id: bookIssues.id }).from(bookIssues).where(and(eq(bookIssues.studentId, studentId), isNull(bookIssues.returnedAt))),
    db.select({ fee: studyBookings.feeAmount }).from(studyBookings).where(and(eq(studyBookings.studentId, studentId), eq(studyBookings.status, 'ACTIVE'), isNull(studyBookings.paidAt))),
  ]);
  const fee = fees.filter((f) => f.i.status !== 'PAID').reduce((s, f) => s + f.i.amount, 0), seat = seats.reduce((s, b) => s + b.fee, 0);
  return [fee && `${inr(fee)} in fees`, seat && `${inr(seat)} for the study room`, books.length && `${books.length} library book${books.length > 1 ? 's' : ''} to return`].filter((x): x is string => !!x);
}

async function compose(body: any): Promise<{ kind: Kind; personId: string | null; personName: string; content: OfficeDocumentContent }> {
  const kind = oneOf(body.kind, Object.keys(DOCUMENT_KINDS) as Kind[], 'Document');
  const remarks = text(body.remarks, 'Remarks', { max: 500 });
  const done = (title: string, personId: string | null, personName: string, paragraphs: (string | null)[], rows: [string, string][]) =>
    ({ kind, personId, personName, content: { title, paragraphs: [...paragraphs, remarks].filter((p): p is string => !!p), rows } });

  if (kind === 'GATE_PASS') {
    const name = requiredText(body.name, 'Name', 120), phone = text(body.phone, 'Phone', { max: 20 });
    const rows: [string, string][] = [['Name', name], ...(phone ? [['Phone', phone] as [string, string]] : []), ['To meet', requiredText(body.toMeet, 'Person to meet', 120)], ['Reason', requiredText(body.purpose, 'Reason')],
      ['Time in', new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })]];
    return done('Visitor gate pass', null, name, ['Please return this pass at the reception when you leave.'], rows);
  }

  const id = requiredText(body.personId, DOCUMENT_KINDS[kind] === 'TEACHER' ? 'Teacher' : 'Student', 60);
  if (kind === 'EXPERIENCE') {
    const [t] = await db.select({ id: users.id, name: users.fullName, qualification: teachers.qualification }).from(teachers).innerJoin(users, eq(users.id, teachers.id)).where(eq(teachers.id, id)).limit(1);
    if (!t) throw new HttpError(404, 'Teacher not found.');
    const from = isoDate(body.fromDate, 'Joining date'), to = optionalDate(body.toDate, 'Last working day');
    if (to && to < from) throw new HttpError(400, 'The last working day cannot be before the joining date.');
    const subject = requiredText(body.subject, 'Subject taught', 120);
    return done('Experience certificate', t.id, t.name, [
      to ? `This is to certify that ${t.name} worked at SRCC as a teacher of ${subject} from ${day(from)} to ${day(to)}.` : `This is to certify that ${t.name} has been working at SRCC as a teacher of ${subject} since ${day(from)}.`,
    ], [['Name', t.name], ...(t.qualification ? [['Qualification', t.qualification] as [string, string]] : []), ['Subject', subject], ['Joined', day(from)], ...(to ? [['Last working day', day(to)] as [string, string]] : [])]);
  }

  const s = await loadStudent(id);
  const purpose = text(body.purpose, 'Purpose');
  const admitted = () => { const d = optionalDate(body.fromDate, 'Admission date') ?? s.admittedOn; if (!d) throw new HttpError(400, 'Enter the admission date.'); return d; };
  const forSession = s.sessionName ? ` for the session ${s.sessionName}` : '';
  const mustHaveClass = () => { if (!s.className) throw new HttpError(409, `${s.name} is not in any batch, so this cannot be certified.`); };
  switch (kind) {
    case 'BONAFIDE':
      mustHaveClass();
      return done('Bonafide certificate', s.id, s.name, [`This is to certify that ${s.name} is a student of SRCC, studying in ${s.className}${forSession}.`, purpose && `This certificate is issued on the student's request for ${purpose}.`], s.rows);
    case 'ADMISSION':
      mustHaveClass();
      return done('Admission letter', s.id, s.name, [`We are pleased to confirm the admission of ${s.name} to ${s.className} at SRCC${forSession}.`], [...s.rows, ['Admission date', day(admitted())]]);
    case 'CHARACTER':
      return done('Character certificate', s.id, s.name, [`This is to certify that ${s.name}${s.className ? `, of ${s.className},` : ''} has been a student of SRCC since ${day(admitted())}. To the best of our knowledge, the student's conduct has been good.`, purpose && `This certificate is issued on the student's request for ${purpose}.`], s.rows);
    case 'LEAVING': {
      const from = admitted(), last = isoDate(body.toDate, 'Last day');
      if (last < from) throw new HttpError(400, 'The last day cannot be before the admission date.');
      return done('Leaving certificate', s.id, s.name, [`This is to certify that ${s.name} was a student of SRCC from ${day(from)} to ${day(last)}.`], [...s.rows, ['Admission date', day(from)], ['Last day', day(last)], ['Reason for leaving', requiredText(body.purpose, 'Reason for leaving')]]);
    }
    case 'NO_DUES': {
      const dues = await duesOf(s.id);
      if (dues.length) throw new HttpError(409, `${s.name} still has ${dues.join(', ')}.`);
      return done('No dues certificate', s.id, s.name, [`This is to certify that ${s.name} has no fees, study room charges or library books pending at SRCC as on ${day(new Date())}.`], s.rows);
    }
    default: {
      const fees = await installmentsOf(s.id);
      if (!fees.length) throw new HttpError(409, `${s.name} has no fee plan yet.`);
      const paid = fees.filter((f) => f.i.status === 'PAID').reduce((t, f) => t + f.i.amount, 0), total = fees.reduce((t, f) => t + f.i.amount, 0);
      return done('Fee statement', s.id, s.name, [`Fee statement of ${s.name} as on ${day(new Date())}.`], [
        ...s.rows.filter(([k]) => k === 'Admission number' || k === 'Class' || k === 'Session'),
        ...fees.map((f): [string, string] => [`${f.batch}, installment ${f.i.installmentNumber}`, `${inr(f.i.amount)}, ${f.i.status === 'PAID' ? `paid on ${day(f.i.paidAt ?? f.i.dueDate)}` : `due on ${day(f.i.dueDate)}`}`]),
        ['Total fees', inr(total)], ['Paid', inr(paid)], ['Still to pay', inr(total - paid)],
      ]);
    }
  }
}

const shape = (d: typeof officeDocuments.$inferSelect) => ({ ...d, number: documentNumber(d.seq) });

export const listOfficeDocuments = route(['ADMIN'], async () => ({ documents: (await db.select().from(officeDocuments).orderBy(desc(officeDocuments.seq)).limit(1000)).map(shape) }));
export const previewOfficeDocument = route(['ADMIN'], async ({ body }) => ({ document: await compose(body) }));
export const issueOfficeDocument = route(['ADMIN'], async ({ user, body }) => {
  const [row] = await db.insert(officeDocuments).values({ ...(await compose(body)), issuedBy: user.id }).returning();
  return { document: shape(row) };
});
export const cancelOfficeDocument = route(['ADMIN'], async ({ params, body }) => {
  const reason = requiredText(body.reason, 'Reason');
  const [row] = await db.update(officeDocuments).set({ cancelledAt: new Date(), cancelReason: reason }).where(and(eq(officeDocuments.id, params.id), isNull(officeDocuments.cancelledAt))).returning();
  if (!row) throw new HttpError(409, 'This document was not found or is already cancelled.');
  return { document: shape(row) };
});
