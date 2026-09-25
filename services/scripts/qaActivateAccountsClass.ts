import { db } from '../shared/db';
import { classes } from '../shared/schema';
import { eq } from 'drizzle-orm';

async function main() {
  await db.update(classes).set({ status: 'ACTIVE' }).where(eq(classes.id, '9f003fe9-f4c6-45fa-a448-fe5f433d1684'));
  console.log('accounts class set ACTIVE');
  process.exit(0);
}
main();
