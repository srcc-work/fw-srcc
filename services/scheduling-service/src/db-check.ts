import { db } from '../../shared/db';
import { classes } from '../../shared/schema';
import { eq } from 'drizzle-orm';

async function run() {
  const activeClasses = await db.select().from(classes).where(eq(classes.status, 'ACTIVE'));
  console.log("ACTIVE CLASSES:");
  console.log(JSON.stringify(activeClasses, null, 2));
  process.exit(0);
}

run();
