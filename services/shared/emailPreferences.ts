import { inArray } from 'drizzle-orm';
import { db } from './db';
import { emailPreferences } from './schema';

/** Emails a person may switch on or off. Anything not listed (fees, salary,
 * admission, sign-in and moderation) is always sent. Class reminders start off:
 * one email per class per student would soon use up the mailbox's daily limit. */
export const EMAIL_CHOICES = { REMINDERS: false, TIMETABLE: true, TESTS: true, ANNOUNCEMENTS: true } as const;
export type EmailChoice = keyof typeof EMAIL_CHOICES;

export function emailChoiceFor(category: string, type: string): EmailChoice | null {
  if (type === 'UPCOMING_CLASS') return 'REMINDERS';
  if (category === 'EXAM') return 'TESTS';
  if (category === 'BROADCAST') return 'ANNOUNCEMENTS';
  return category === 'CLASS' || category === 'SCHEDULE' || category === 'BATCH' ? 'TIMETABLE' : null;
}

/** Drops the people who switched this kind of email off. */
export async function wantEmail(userIds: string[], choice: EmailChoice | null): Promise<string[]> {
  if (!choice || userIds.length === 0) return userIds;
  const rows = await db.select().from(emailPreferences).where(inArray(emailPreferences.userId, userIds));
  const saved = new Map(rows.map((r) => [r.userId, r.choices[choice]]));
  return userIds.filter((id) => saved.get(id) ?? EMAIL_CHOICES[choice]);
}
