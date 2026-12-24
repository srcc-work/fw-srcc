import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { asc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '../../shared/db';
import { classes, faceProfiles, platformSettings, students, users } from '../../shared/schema';
import { classRoster } from './attendanceControllers';
import { HttpError, oneOf, requiredText, route } from './http';

// Faces are turned into numbers in the browser, so no photo is ever uploaded. The
// numbers are encrypted here and compared here: they are never sent to a browser.
const SIZE = 1024;
// Measured on sample photos: the same person scored 0.97 to 1.04 (0.59 to 0.75 when
// small and blurred), different people up to 0.59. Strict on purpose: a missed face is
// marked by hand, but a wrong match marks an absent student present.
export const MATCH_MIN = 0.72, MATCH_GAP = 0.1;

function key(): Buffer {
  const k = Buffer.from(process.env.FACE_DATA_KEY ?? '', 'base64');
  if (k.length !== 32) throw new HttpError(503, 'Face attendance is not set up on the server yet.');
  return k;
}
export function seal(templates: number[][], studentId: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv); c.setAAD(Buffer.from(studentId));
  const data = Buffer.concat([c.update(Buffer.from(Float32Array.from(templates.flat()).buffer)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}
export function unseal(sealed: string, studentId: string): Float32Array[] {
  const b = Buffer.from(sealed, 'base64'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12)); d.setAAD(Buffer.from(studentId)); d.setAuthTag(b.subarray(12, 28));
  const raw = Buffer.concat([d.update(b.subarray(28)), d.final()]), all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  return Array.from({ length: all.length / SIZE }, (_, i) => all.subarray(i * SIZE, (i + 1) * SIZE));
}

/** Same formula and defaults as the Human library's match.similarity, but not
 * capped at 1, so two very close scores can still be told apart. */
export function similarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.max(0, (1 - Math.sqrt(25 * sum) / 100 - 0.2) / 0.6);
}

function descriptors(value: unknown, max: number): number[][] {
  if (!Array.isArray(value) || value.length < 1 || value.length > max || value.some((d) => !Array.isArray(d) || d.length !== SIZE || d.some((n) => typeof n !== 'number' || !Number.isFinite(n)))) throw new HttpError(400, 'No clear face was captured. Please try again.');
  return value as number[][];
}

/** Assigns each face to at most one student, and each student to at most one face. */
export function assignFaces(faces: number[][], people: { id: string; templates: ArrayLike<number>[] }[]): (string | null)[] {
  const scores = faces.map((f) => people.map((p) => Math.max(...p.templates.map((t) => similarity(f, t)))));
  const pairs = scores.flatMap((row, face) => row.map((score, person) => ({ face, person, score }))).filter((p) => p.score >= MATCH_MIN
    // Unsure between two students means no match, not a guess.
    && scores[p.face].every((other, i) => i === p.person || p.score - other >= MATCH_GAP)).sort((a, b) => b.score - a.score);
  const out: (string | null)[] = faces.map(() => null), taken = new Set<number>();
  for (const p of pairs) if (out[p.face] === null && !taken.has(p.person)) { out[p.face] = people[p.person].id; taken.add(p.person); }
  return out;
}

const isEnabled = async () => (await db.select({ on: platformSettings.faceAttendanceEnabled }).from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1))[0]?.on ?? false;

export const listFaceProfiles = route(['ADMIN'], async () => ({
  enabled: await isEnabled(), configured: Buffer.from(process.env.FACE_DATA_KEY ?? '', 'base64').length === 32,
  students: await db.select({ id: users.id, fullName: users.fullName, consentName: faceProfiles.consentName, consentRelation: faceProfiles.consentRelation, consentAt: faceProfiles.consentAt })
    .from(students).innerJoin(users, eq(students.id, users.id)).leftJoin(faceProfiles, eq(faceProfiles.studentId, users.id)).where(isNull(users.deletedAt)).orderBy(asc(users.fullName)),
}));

export const saveFaceProfile = route(['ADMIN'], async ({ user, params, body }) => {
  if (body.consentConfirmed !== true) throw new HttpError(400, 'Written consent from a parent or guardian is needed first.');
  const consentName = requiredText(body.consentName, 'Name of the person giving consent', 120);
  const consentRelation = oneOf(body.consentRelation, ['Father', 'Mother', 'Guardian', 'Self (18 or older)'] as const, 'Relation');
  const templates = descriptors(body.descriptors, 5);
  const [student] = await db.select({ id: students.id }).from(students).where(eq(students.id, params.studentId)).limit(1);
  if (!student) throw new HttpError(404, 'Student not found.');
  const values = { encryptedTemplates: seal(templates, student.id), consentName, consentRelation, consentAt: new Date(), recordedBy: user.id };
  await db.insert(faceProfiles).values({ studentId: student.id, ...values }).onConflictDoUpdate({ target: faceProfiles.studentId, set: values });
  return {};
});

export const deleteFaceProfile = route(['ADMIN'], async ({ params }) => { await db.delete(faceProfiles).where(eq(faceProfiles.studentId, params.studentId)); return {}; });

export const saveFaceSettings = route(['ADMIN'], async ({ user, body }) => {
  if (body.enabled === true) key();
  const values = { faceAttendanceEnabled: body.enabled === true, updatedAt: new Date(), updatedBy: user.id };
  await db.insert(platformSettings).values({ id: 'default', ...values }).onConflictDoUpdate({ target: platformSettings.id, set: values });
  return {};
});

async function classProfiles(user: { id: string; roles: string[] }, classId: string) {
  const [c] = await db.select({ id: classes.id, batchId: classes.batchId, teacherId: classes.teacherId }).from(classes).where(eq(classes.id, classId)).limit(1);
  if (!c) throw new HttpError(404, 'Class not found.');
  if (c.teacherId !== user.id && !user.roles.includes('ADMIN')) throw new HttpError(403, 'This is not your class.');
  const ids = (await classRoster(c)).map((s) => s.id);
  return ids.length ? db.select().from(faceProfiles).where(inArray(faceProfiles.studentId, ids)) : [];
}

export const getFaceStatus = route(['TEACHER', 'ADMIN'], async ({ user, params }) => {
  const enabled = await isEnabled();
  return { enabled, enrolled: enabled ? (await classProfiles(user, params.classId)).map((p) => p.studentId) : [] };
});

export const matchFaces = route(['TEACHER', 'ADMIN'], async ({ user, params, body }) => {
  if (!(await isEnabled())) throw new HttpError(403, 'Face attendance is switched off.');
  const faces = descriptors(body.descriptors, 20);
  const people = (await classProfiles(user, params.classId)).map((p) => ({ id: p.studentId, templates: unseal(p.encryptedTemplates, p.studentId) }));
  return { matches: assignFaces(faces, people) };
});
