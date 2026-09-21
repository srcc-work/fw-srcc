import { db } from '../shared/db';
import { desc, eq } from 'drizzle-orm';
import { doubts, users } from '../shared/schema';

const rows = await db.select().from(doubts).orderBy(desc(doubts.createdAt)).limit(1);
console.log(JSON.stringify(rows, null, 2));
if (rows[0]) {
  const u = await db.select().from(users).where(eq(users.id, rows[0].teacherId));
  console.log('TEACHER_EMAIL:', u[0]?.email);
}
process.exit(0);
