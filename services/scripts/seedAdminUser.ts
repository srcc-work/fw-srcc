// One-off: create a real Supabase auth identity + matching users/admins rows
// so there's an ADMIN-role account to log into the admin frontend with.
// Mirrors the GoTrue admin REST pattern in auth-service/src/adminUsersControllers.ts
// and the users/role-table insert pattern in auth-service/src/controllers.ts (register flow).
import { db } from '../shared/db';
import { users, admins } from '../shared/schema';
import { eq } from 'drizzle-orm';

const EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@srcc.example';
const PASSWORD = process.env.SEED_ADMIN_PASSWORD || crypto.randomUUID();
const FULL_NAME = 'SRCC Admin';

async function main() {
  const existing = await db.select().from(users).where(eq(users.email, EMAIL)).limit(1);
  if (existing[0]) {
    const adminRow = await db.select().from(admins).where(eq(admins.id, existing[0].id)).limit(1);
    if (adminRow[0]) {
      console.log(`Admin already exists: ${EMAIL} (id ${existing[0].id}) - nothing to do.`);
      return;
    }
    await db.insert(admins).values({ id: existing[0].id }).onConflictDoNothing();
    console.log(`Existing user ${EMAIL} promoted to ADMIN.`);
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
      user_metadata: { full_name: FULL_NAME },
    }),
  });
  const authUser = await res.json();
  if (!res.ok) {
    throw new Error(`GoTrue createUser failed: ${authUser.msg || JSON.stringify(authUser)}`);
  }

  await db.insert(users).values({ id: authUser.id, email: EMAIL, fullName: FULL_NAME });
  await db.insert(admins).values({ id: authUser.id });

  console.log('Admin account created:');
  console.log(`  email:    ${EMAIL}`);
  console.log(`  password: ${PASSWORD}`);
  console.log(`  user id:  ${authUser.id}`);
}

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
