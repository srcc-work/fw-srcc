import { db } from './db';
import { eq } from 'drizzle-orm';
import { users, students, teachers } from './schema';
import { generateAuthLink } from './email/generateAuthLink';

/**
 * Admin-approval account creation - locked 2026-09-12: uses GoTrue's own
 * admin generate_link(invite) call to create the auth.users row (it creates
 * the user if the email doesn't exist yet, then returns both the user and an
 * action_link), then mirrors that same id into our own users/students/teachers
 * rows and sends the "set your own password" invite email via the existing
 * generateAuthLink helper. One call covers both "create the account" and
 * "send the invite-link" - matches CLAUDE.md's locked "invite-link,
 * self-set-password" enrollment pattern for both the self-serve student flow
 * and the teacher-application flow.
 */
export async function provisionInvitedAccount({
  email,
  fullName,
  role,
  triggeredBy,
  extra,
}: {
  email: string;
  fullName: string;
  role: 'STUDENT' | 'TEACHER';
  triggeredBy: string | null;
  extra?: Record<string, any>;
}): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await db.select({ id: users.id }).from(users)
    .where(eq(users.email, normalizedEmail)).limit(1);
  if (existing.length > 0) {
    return { ok: false, error: 'An account with this email already exists.' };
  }

  const r = await generateAuthLink('invite', normalizedEmail, null, triggeredBy, 'invite');
  if (!r.ok || !r.authUserId) {
    return { ok: false, error: r.error || 'Failed to create the account via invite.' };
  }
  const userId = r.authUserId;

  // Neither GoTrue's admin/generate_link nor Supabase's native /auth/v1/invite
  // (see generateAuthLink.ts) set user_metadata.role on the created auth.users
  // row - login's callback page gates non-admin login on that field being
  // present ("Your account isn't fully set up yet"), so without this every
  // invited account would be permanently unable to log in.
  await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
    },
    body: JSON.stringify({ user_metadata: { role } }),
  }).catch((err) => console.error('Failed to set user_metadata.role after invite:', err));

  await db.insert(users).values({ id: userId, email: normalizedEmail, fullName });
  if (role === 'TEACHER') {
    await db.insert(teachers).values({ id: userId, ...extra });
  } else {
    await db.insert(students).values({ id: userId, ...extra });
  }

  return { ok: true, userId };
}
