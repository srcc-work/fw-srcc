import { db } from '../shared/db';
import { exams } from '../shared/schema';
import { desc } from 'drizzle-orm';
const rows = await db.select().from(exams).orderBy(desc(exams.createdAt)).limit(1);
console.log(JSON.stringify(rows, null, 2));
process.exit(0);
