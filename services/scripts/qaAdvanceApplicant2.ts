import { db } from '../shared/db';
import { studentRegistrations, batches } from '../shared/schema';
import { eq, like } from 'drizzle-orm';

const apps = await db.select().from(studentRegistrations).where(like(studentRegistrations.email, 'qa-test-%'));
const app = apps[0];
const batch = await db.select().from(batches).where(eq(batches.subject, 'Accounts')).limit(1);
await db.update(studentRegistrations)
  .set({ status: 'PENDING_APPROVAL', assignedBatchId: batch[0].id })
  .where(eq(studentRegistrations.id, app.id));
console.log('Advanced to PENDING_APPROVAL, assignedBatchId', batch[0].id);
process.exit(0);
