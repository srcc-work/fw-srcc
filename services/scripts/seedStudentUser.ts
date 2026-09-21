// One-off: create a real Supabase auth identity + matching users/students rows
// so there's a STUDENT-role account to log into the class frontend with.
// Mirrors seedAdminUser.ts exactly, just against the students table.
import { db } from '../shared/db';
import { users, students } from '../shared/schema';
import { eq } from 'drizzle-orm';

const EMAIL = process.env.SEED_STUDENT_EMAIL || 'student@srcc.example';
const PASSWORD = process.env.SEED_STUDENT_PASSWORD || crypto.randomUUID();
const FULL_NAME = 'SRCC Student';

async function main() {
  const existing = await db.select().from(users).where(eq(users.email, EMAIL)).limit(1);
  if (existing[0]) {
    const studentRow = await db.select().from(students).where(eq(students.id, existing[0].id)).limit(1);
    if (studentRow[0]) {
      console.log(`Student already exists: ${EMAIL} (id ${existing[0].id}) - nothing to do.`);
      return;
    }
    await db.insert(students).values({ id: existing[0].id }).onConflictDoNothing();
    console.log(`Existing user ${EMAIL} promoted to STUDENT.`);
    return;
  }

  const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: FULL_NAME, role: 'STUDENT' },
    }),
  });
  const authUser = await res.json();
  if (!res.ok) {
    throw new Error(`GoTrue createUser failed: ${authUser.msg || JSON.stringify(authUser)}`);
  }

  await db.insert(users).values({ id: authUser.id, email: EMAIL, fullName: FULL_NAME });
  await db.insert(students).values({ id: authUser.id });

  console.log('Student account created:');
  console.log(`  email:    ${EMAIL}`);
  console.log(`  password: ${PASSWORD}`);
  console.log(`  user id:  ${authUser.id}`);
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
