import { db } from '../shared/db';
import { certificates, bookIssues, users } from '../shared/schema';
import { desc, eq } from 'drizzle-orm';

const certs = await db.select().from(certificates).orderBy(desc(certificates.id)).limit(3);
const issues = await db.select().from(bookIssues).orderBy(desc(bookIssues.id)).limit(3);
console.log('CERTS:', JSON.stringify(certs));
console.log('ISSUES:', JSON.stringify(issues));
for (const c of certs) {
  const u = await db.select().from(users).where(eq(users.id, c.studentId));
  console.log('CERT_STUDENT:', c.id, u[0]?.email);
}
for (const i of issues) {
  const u = await db.select().from(users).where(eq(users.id, i.studentId));
  console.log('ISSUE_STUDENT:', i.id, u[0]?.email);
}
process.exit(0);
