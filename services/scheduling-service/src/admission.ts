import { db } from '../../shared/db';
import { academicSessions, batches, batchStudents, BLOOD_GROUPS, studentProfiles, students, teachers, users, type AdmissionDetails } from '../../shared/schema';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { signRecordingUrl } from '../../shared/storageUrl';
import { HttpError, isoDate, oneOf, route, text, todayIST } from './http';

export { HttpError as AdmissionError };

const TEXT_FIELDS = {
  schoolName: ['School name', 150], courseName: ['Course', 100],
  address: ['Address', 500], city: ['City', 100],
  fatherName: ["Father's name", 100], fatherOccupation: ["Father's occupation", 100],
  motherName: ["Mother's name", 100], motherOccupation: ["Mother's occupation", 100],
  emergencyContactName: ['Emergency contact name', 100], referredByName: ['Referred by', 100],
} as const;
const PHONE_FIELDS = { fatherPhone: "Father's number", motherPhone: "Mother's number", emergencyContactPhone: 'Emergency contact number' } as const;
const EMAIL_FIELDS = { fatherEmail: "Father's email", motherEmail: "Mother's email" } as const;

/** Normalises to 10 digits, or null when empty. */
export function phone(value: unknown, label: string): string | null {
  const v = String(value ?? '').replace(/[\s-]/g, '').replace(/^(\+91|0)/, '');
  if (!v) return null;
  if (!/^[6-9]\d{9}$/.test(v)) throw new HttpError(400, `${label} must be a valid 10-digit mobile number.`);
  return v;
}

/** Validates an admission form. Only fields present in `raw` are returned, so
 * the same function serves create (everything) and partial edits. `requireCore`
 * enforces what the public form needs before an application can be reviewed. */
export function parseAdmission(raw: any, { requireCore }: { requireCore: boolean }): AdmissionDetails {
  const body = raw && typeof raw === 'object' ? raw : {};
  const out: AdmissionDetails = {};
  for (const [k, [label, max]] of Object.entries(TEXT_FIELDS)) if (k in body) (out as any)[k] = text(body[k], label, { max });
  for (const [k, label] of Object.entries(PHONE_FIELDS)) if (k in body) (out as any)[k] = phone(body[k], label);
  for (const [k, label] of Object.entries(EMAIL_FIELDS)) {
    if (!(k in body)) continue;
    const v = text(body[k], label, { max: 200 });
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new HttpError(400, `${label} is not a valid email address.`);
    (out as any)[k] = v?.toLowerCase() ?? null;
  }
  if ('dateOfBirth' in body) {
    out.dateOfBirth = body.dateOfBirth ? isoDate(body.dateOfBirth, 'Date of birth') : null;
    if (out.dateOfBirth && (out.dateOfBirth >= todayIST() || out.dateOfBirth < '1940-01-01')) throw new HttpError(400, 'Check the date of birth.');
  }
  if ('bloodGroup' in body) out.bloodGroup = body.bloodGroup ? oneOf(body.bloodGroup, BLOOD_GROUPS, 'Blood group') : null;
  if ('pincode' in body) {
    out.pincode = text(body.pincode, 'PIN code', { max: 6 });
    if (out.pincode && !/^[1-9]\d{5}$/.test(out.pincode)) throw new HttpError(400, 'PIN code must be 6 digits.');
  }
  if ('academicSessionId' in body) {
    out.academicSessionId = body.academicSessionId || null;
    if (out.academicSessionId && !/^[0-9a-f-]{36}$/i.test(out.academicSessionId)) throw new HttpError(400, 'Choose a valid session.');
  }
  if (requireCore) {
    if (!out.dateOfBirth) throw new HttpError(400, 'Date of birth is required.');
    if (!out.address) throw new HttpError(400, 'Address is required.');
    if (!(out.fatherName && out.fatherPhone) && !(out.motherName && out.motherPhone)) {
      throw new HttpError(400, "Enter the name and number of at least one parent.");
    }
  }
  return out;
}

export async function saveStudentProfile(studentId: string, details: AdmissionDetails) {
  await db.insert(studentProfiles).values({ studentId, ...details })
    .onConflictDoUpdate({ target: studentProfiles.studentId, set: { ...details, updatedAt: new Date() } });
}

export const admissionNumber = (seq: number) => `ADM-${String(seq).padStart(5, '0')}`;

export async function loadStudentProfile(studentId: string) {
  const [row] = await db.select({ profile: studentProfiles, sessionName: academicSessions.name }).from(studentProfiles)
    .leftJoin(academicSessions, eq(studentProfiles.academicSessionId, academicSessions.id))
    .where(eq(studentProfiles.studentId, studentId)).limit(1);
  return row ? { ...row.profile, admissionNumber: admissionNumber(row.profile.admissionSeq), sessionName: row.sessionName } : null;
}

export const getStudentAdmission = route(['ADMIN'], async ({ params }) => ({ profile: await loadStudentProfile(params.id) }));

export const updateStudentAdmission = route(['ADMIN'], async ({ params, body }) => {
  const [s] = await db.select({ id: students.id }).from(students).where(eq(students.id, params.id)).limit(1);
  if (!s) throw new HttpError(404, 'Student not found.');
  await saveStudentProfile(params.id, parseAdmission(body, { requireCore: false }));
  return { profile: await loadStudentProfile(params.id) };
});

export const getMyAdmission = route(['STUDENT'], async ({ user }) => ({ profile: await loadStudentProfile(user.id) }));

/** Everything printed on an ID card, for one audience at a time. */
export const getIdCards = route(['ADMIN'], async ({ query }) => {
  const type = oneOf(query.type, ['student', 'teacher'] as const, 'type');
  if (type === 'teacher') {
    const rows = await db.select({ id: users.id, fullName: users.fullName, avatarUrl: users.avatarUrl, phone: teachers.phone, qualification: teachers.qualification })
      .from(teachers).innerJoin(users, eq(teachers.id, users.id)).where(isNull(users.deletedAt)).orderBy(asc(users.fullName));
    return { cards: await Promise.all(rows.map(async (r) => ({
      id: r.id, fullName: r.fullName, number: `T-${r.id.slice(0, 6).toUpperCase()}`, photoUrl: await signRecordingUrl(r.avatarUrl),
      line: r.qualification, phone: r.phone, bloodGroup: null, sessionName: null,
    }))) };
  }
  const rows = await db.select({
    id: users.id, fullName: users.fullName, avatarUrl: users.avatarUrl, phone: students.phone,
    seq: studentProfiles.admissionSeq, bloodGroup: studentProfiles.bloodGroup, fatherPhone: studentProfiles.fatherPhone,
    motherPhone: studentProfiles.motherPhone, emergency: studentProfiles.emergencyContactPhone, sessionName: academicSessions.name,
  }).from(students).innerJoin(users, eq(students.id, users.id))
    .leftJoin(studentProfiles, eq(studentProfiles.studentId, students.id))
    .leftJoin(academicSessions, eq(studentProfiles.academicSessionId, academicSessions.id))
    .where(isNull(users.deletedAt)).orderBy(asc(users.fullName));
  const ids = rows.map((r) => r.id);
  const memberships = ids.length ? await db.select({ studentId: batchStudents.studentId, name: batches.name }).from(batchStudents)
    .innerJoin(batches, eq(batchStudents.batchId, batches.id)).where(and(inArray(batchStudents.studentId, ids), eq(batches.isDeleted, false))) : [];
  const batchOf = new Map(memberships.map((m) => [m.studentId, m.name]));
  return { cards: await Promise.all(rows.map(async (r) => ({
    id: r.id, fullName: r.fullName, number: r.seq ? admissionNumber(r.seq) : null, photoUrl: await signRecordingUrl(r.avatarUrl),
    line: batchOf.get(r.id) ?? null, phone: r.emergency ?? r.fatherPhone ?? r.motherPhone ?? r.phone, bloodGroup: r.bloodGroup, sessionName: r.sessionName,
  }))) };
});
