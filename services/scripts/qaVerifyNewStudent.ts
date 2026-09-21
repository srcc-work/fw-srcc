import { db } from '../shared/db';
import { users, students, batchStudents } from '../shared/schema';
import { eq } from 'drizzle-orm';

const u = await db.select().from(users).where(eq(users.id, '13ce2852-b391-404d-b4f2-fd218adfa517'));
const s = await db.select().from(students).where(eq(students.id, '13ce2852-b391-404d-b4f2-fd218adfa517'));
const bs = await db.select().from(batchStudents).where(eq(batchStudents.studentId, '13ce2852-b391-404d-b4f2-fd218adfa517'));
console.log('user:', JSON.stringify(u));
console.log('student:', JSON.stringify(s));
console.log('batchStudents:', JSON.stringify(bs));
process.exit(0);
