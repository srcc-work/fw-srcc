import { db } from '../shared/db';
import { desc } from 'drizzle-orm';
import { doubts } from '../shared/schema';

const rows = await db.select().from(doubts).orderBy(desc(doubts.createdAt)).limit(3);
console.log(JSON.stringify(rows, null, 2));
process.exit(0);
