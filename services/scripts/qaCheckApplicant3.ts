import { db } from '../shared/db';
import { studentRegistrations, users, students } from '../shared/schema';
import { eq } from 'drizzle-orm';
const app = await db.select().from(studentRegistrations).where(eq(studentRegistrations.id, '12cc2fe2-0b90-40bb-985e-db9a55ab2f53'));
console.log(JSON.stringify(app, null, 2));
if (app[0]?.createdUserId) {
  const u = await db.select().from(users).where(eq(users.id, app[0].createdUserId));
  console.log('USER', JSON.stringify(u));
  const s = await db.select().from(students).where(eq(students.id, app[0].createdUserId));
  console.log('STUDENT_ROW', JSON.stringify(s));
}
process.exit(0);
