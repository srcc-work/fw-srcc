import { db } from '../shared/db';
import { attendanceRecords, users } from '../shared/schema';
import { desc, eq } from 'drizzle-orm';

const rows = await db.select().from(attendanceRecords).orderBy(desc(attendanceRecords.updatedAt ?? attendanceRecords.classId)).limit(5);
for (const r of rows) {
  const u = await db.select().from(users).where(eq(users.id, r.studentId));
  console.log(JSON.stringify(r), u[0]?.email);
}
process.exit(0);
