import { db } from '../shared/db';
import { users, teachers } from '../shared/schema';
import { eq } from 'drizzle-orm';

const rows = await db.select({ id: users.id, email: users.email, name: users.fullName })
  .from(teachers).innerJoin(users, eq(users.id, teachers.id)).limit(10);
console.log(JSON.stringify(rows, null, 2));
process.exit(0);
