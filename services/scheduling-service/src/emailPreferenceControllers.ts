import { eq } from 'drizzle-orm';
import { db } from '../../shared/db';
import { EMAIL_CHOICES, type EmailChoice } from '../../shared/emailPreferences';
import { emailPreferences } from '../../shared/schema';
import { HttpError, route } from './http';

const load = async (userId: string) => {
  const [row] = await db.select().from(emailPreferences).where(eq(emailPreferences.userId, userId)).limit(1);
  return { ...EMAIL_CHOICES, ...row?.choices } as Record<EmailChoice, boolean>;
};

export const getMyEmailPreferences = route(['ADMIN', 'TEACHER', 'STUDENT'], async ({ user }) => ({ choices: await load(user.id) }));

export const saveMyEmailPreference = route(['ADMIN', 'TEACHER', 'STUDENT'], async ({ user, body }) => {
  if (!Object.hasOwn(EMAIL_CHOICES, String(body.choice)) || typeof body.on !== 'boolean') throw new HttpError(400, 'Unknown email setting.');
  const choices = { ...(await load(user.id)), [body.choice]: body.on };
  await db.insert(emailPreferences).values({ userId: user.id, choices }).onConflictDoUpdate({ target: emailPreferences.userId, set: { choices, updatedAt: new Date() } });
  return { choices };
});
