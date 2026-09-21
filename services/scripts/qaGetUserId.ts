import { db } from '../shared/db';
import { users } from '../shared/schema';
import { eq } from 'drizzle-orm';
const u = await db.select().from(users).where(eq(users.email, process.argv[2]));
console.log(u[0]?.id);
process.exit(0);
