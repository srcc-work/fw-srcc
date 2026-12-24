import { and, asc, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { db } from '../../shared/db';
import { platformSettings, students, teachers, users, whatsappContacts, whatsappMessages } from '../../shared/schema';
import { WHATSAPP_CATEGORIES, deliverQueued, isWhatsAppConfigured } from '../../shared/whatsapp';
import { phone } from './admission';
import { HttpError, route } from './http';

const settingsRow = async () => (await db.select({ enabled: platformSettings.whatsappEnabled, categories: platformSettings.whatsappCategories }).from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1))[0] ?? { enabled: false, categories: null };

async function saveContact(userId: string, body: any, source: 'SELF' | 'OFFICE', recordedBy: string) {
  const number = phone(body.phone, 'WhatsApp number');
  if (!number) throw new HttpError(400, 'WhatsApp number is required.');
  const values = { phone: number, optedIn: body.optedIn === true, source, recordedBy, updatedAt: new Date() };
  const [contact] = await db.insert(whatsappContacts).values({ userId, ...values }).onConflictDoUpdate({ target: whatsappContacts.userId, set: values }).returning();
  return { contact };
}

export const getMyWhatsApp = route(['STUDENT', 'TEACHER'], async ({ user }) => {
  const [contact] = await db.select().from(whatsappContacts).where(eq(whatsappContacts.userId, user.id)).limit(1);
  const [s] = await db.select({ phone: students.phone }).from(students).where(eq(students.id, user.id)).limit(1);
  const [t] = await db.select({ phone: teachers.phone }).from(teachers).where(eq(teachers.id, user.id)).limit(1);
  return { available: isWhatsAppConfigured() && (await settingsRow()).enabled, phone: contact?.phone ?? s?.phone ?? t?.phone ?? '', optedIn: contact?.optedIn ?? false };
});
export const saveMyWhatsApp = route(['STUDENT', 'TEACHER'], ({ user, body }) => saveContact(user.id, body, 'SELF', user.id));

export const getWhatsAppAdmin = route(['ADMIN'], async () => {
  const contact = { contactPhone: whatsappContacts.phone, optedIn: whatsappContacts.optedIn, source: whatsappContacts.source };
  const people = (table: typeof students | typeof teachers, role: string) => db.select({ id: users.id, fullName: users.fullName, phone: table.phone, ...contact })
    .from(table).innerJoin(users, eq(table.id, users.id)).leftJoin(whatsappContacts, eq(whatsappContacts.userId, users.id))
    .where(isNull(users.deletedAt)).orderBy(asc(users.fullName)).then((rows) => rows.map(({ contactPhone, phone: p, ...r }) => ({ ...r, role, phone: contactPhone ?? p, optedIn: r.optedIn ?? false })));
  const [s, t, messages, settings] = await Promise.all([
    people(students, 'Student'), people(teachers, 'Teacher'),
    db.select({ id: whatsappMessages.id, name: users.fullName, direction: whatsappMessages.direction, phone: whatsappMessages.phone, title: whatsappMessages.title, body: whatsappMessages.body, status: whatsappMessages.status, error: whatsappMessages.error, createdAt: whatsappMessages.createdAt })
      .from(whatsappMessages).leftJoin(users, eq(whatsappMessages.userId, users.id)).orderBy(desc(whatsappMessages.createdAt)).limit(200),
    settingsRow(),
  ]);
  return { configured: isWhatsAppConfigured(), webhookReady: Boolean(process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN), settings: { enabled: settings.enabled, categories: settings.categories ?? [...WHATSAPP_CATEGORIES] }, people: [...s, ...t], messages };
});

export const saveWhatsAppSettings = route(['ADMIN'], async ({ user, body }) => {
  const categories = Array.isArray(body.categories) ? WHATSAPP_CATEGORIES.filter((c) => body.categories.includes(c)) : [...WHATSAPP_CATEGORIES];
  if (body.enabled === true && !isWhatsAppConfigured()) throw new HttpError(409, 'Add the Meta access token and phone number ID on the server first.');
  const values = { whatsappEnabled: body.enabled === true, whatsappCategories: categories, updatedAt: new Date(), updatedBy: user.id };
  await db.insert(platformSettings).values({ id: 'default', ...values }).onConflictDoUpdate({ target: platformSettings.id, set: values });
  return {};
});

export const saveContactAdmin = route(['ADMIN'], async ({ user, params, body }) => {
  if (body.optedIn === true && body.consentConfirmed !== true) throw new HttpError(400, 'Confirm that this person agreed to WhatsApp messages.');
  return saveContact(params.userId, body, 'OFFICE', user.id);
});

export const retryMessageAdmin = route(['ADMIN'], async ({ params }) => {
  const [m] = await db.update(whatsappMessages).set({ status: 'QUEUED', attempts: 0, error: null, updatedAt: sql`now()` })
    .where(and(eq(whatsappMessages.id, params.id), eq(whatsappMessages.status, 'FAILED'), ne(whatsappMessages.direction, 'IN'))).returning();
  if (!m) throw new HttpError(409, 'Only failed messages can be sent again.');
  await deliverQueued([m.id]);
  return { message: (await db.select().from(whatsappMessages).where(eq(whatsappMessages.id, m.id)))[0] };
});

/** Sends the real template to the number typed in, so the set-up can be checked before switching on. */
export const sendTestMessageAdmin = route(['ADMIN'], async ({ user, body }) => {
  if (!isWhatsAppConfigured()) throw new HttpError(409, 'Add the Meta access token and phone number ID on the server first.');
  const number = phone(body.phone, 'WhatsApp number');
  if (!number) throw new HttpError(400, 'WhatsApp number is required.');
  const [m] = await db.insert(whatsappMessages).values({ userId: user.id, phone: number, type: 'TEST', title: 'Test message', body: 'WhatsApp is connected.' }).returning();
  await deliverQueued([m.id]);
  const [sent] = await db.select().from(whatsappMessages).where(eq(whatsappMessages.id, m.id));
  if (sent.status !== 'SENT') throw new HttpError(502, sent.error ?? 'The message was not sent.');
  return {};
});
