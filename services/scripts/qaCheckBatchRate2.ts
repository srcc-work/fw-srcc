import { db } from '../shared/db';
import { batches } from '../shared/schema';
import { eq } from 'drizzle-orm';
const b = await db.select().from(batches).where(eq(batches.subject, 'Accounts'));
console.log(JSON.stringify(b, null, 2));
process.exit(0);
