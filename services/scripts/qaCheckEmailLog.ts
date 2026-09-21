import { db } from '../shared/db';
import { emailLogs } from '../shared/schema';
import { desc } from 'drizzle-orm';

const rows = await db.select().from(emailLogs).orderBy(desc(emailLogs.sentAt)).limit(5);
console.log(JSON.stringify(rows, null, 2));
process.exit(0);
