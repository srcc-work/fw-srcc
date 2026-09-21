import { db } from '../shared/db';
import { classes } from '../shared/schema';
import { eq } from 'drizzle-orm';
const rows = await db.select().from(classes).where(eq(classes.id, 'a770c44e-7bfc-46e8-abf5-cb5c10ece9da'));
console.log(JSON.stringify(rows, null, 2));
process.exit(0);
