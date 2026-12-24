import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { db } from './db';
import { platformSettings, users, whatsappContacts, whatsappMessages } from './schema';

// WhatsApp through Meta's Cloud API. Business-started messages must use a template
// Meta has approved. Create one named WHATSAPP_TEMPLATE_NAME, category Utility, body:
//   Hello {{1}}, there is an update from SRCC. {{2}}: {{3}} Please open your SRCC portal for details.
const cfg = () => ({
  token: process.env.WHATSAPP_ACCESS_TOKEN, phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID,
  version: process.env.WHATSAPP_API_VERSION || 'v23.0', template: process.env.WHATSAPP_TEMPLATE_NAME || 'srcc_update', language: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en',
});
export const isWhatsAppConfigured = () => Boolean(cfg().token && cfg().phoneId);

export const WHATSAPP_CATEGORIES = ['CLASS', 'SCHEDULE', 'EXAM', 'BATCH', 'ENROLLMENT', 'SYSTEM', 'BROADCAST'] as const;
// Too frequent, or meaningless outside the app.
const NEVER_SEND = new Set(['AUDIT_LOG', 'NEW_MESSAGE', 'CLASS_HALFWAY']);
const MAX_ATTEMPTS = 3;

const clean = (v: string, max: number) => { const s = v.replace(/\s+/g, ' ').trim(); return s.length > max ? `${s.slice(0, max - 3)}...` : s || '-'; };

/** Copies in-app notifications to WhatsApp for people who opted in. Never throws. */
export async function queueWhatsApp(items: { userId: string; title: string; message: string }[], category: string, type: string): Promise<void> {
  if (!isWhatsAppConfigured() || items.length === 0 || NEVER_SEND.has(type)) return;
  try {
    const [settings] = await db.select({ on: platformSettings.whatsappEnabled, categories: platformSettings.whatsappCategories }).from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1);
    if (!settings?.on || !(settings.categories ?? WHATSAPP_CATEGORIES as readonly string[]).includes(category)) return;
    const contacts = new Map((await db.select().from(whatsappContacts)
      .where(and(inArray(whatsappContacts.userId, items.map((i) => i.userId)), eq(whatsappContacts.optedIn, true)))).map((c) => [c.userId, c.phone]));
    const rows = items.filter((i) => contacts.has(i.userId)).map((i) => ({ userId: i.userId, phone: contacts.get(i.userId)!, type, title: i.title, body: i.message }));
    if (rows.length === 0) return;
    const inserted = await db.insert(whatsappMessages).values(rows).returning({ id: whatsappMessages.id });
    // Not awaited: a slow Meta reply must not slow down the action that caused it.
    void deliverQueued(inserted.map((r) => r.id)).catch((err) => console.error('[WhatsApp] delivery failed:', err.message));
  } catch (err: any) {
    console.error('[WhatsApp] could not queue:', err.message);
  }
}

async function post(payload: Record<string, unknown>): Promise<{ id?: string; error?: string; retry: boolean }> {
  const c = cfg();
  try {
    const res = await fetch(`https://graph.facebook.com/${c.version}/${c.phoneId}/messages`, {
      method: 'POST', headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', ...payload }), signal: AbortSignal.timeout(15_000),
    });
    const data: any = await res.json().catch(() => ({}));
    if (res.ok && data.messages?.[0]?.id) return { id: data.messages[0].id, retry: false };
    const e = data.error ?? {};
    return { error: `${e.code ?? res.status}: ${e.error_data?.details || e.message || 'WhatsApp refused the message'}`, retry: res.status === 429 || res.status >= 500 };
  } catch (err: any) {
    return { error: err.message, retry: true };
  }
}

/** Sends queued messages. Each row is claimed first, so several services can run this at once. */
export async function deliverQueued(ids?: string[]): Promise<void> {
  if (!isWhatsAppConfigured()) return;
  const claimable = and(eq(whatsappMessages.status, 'QUEUED'), eq(whatsappMessages.direction, 'OUT'), ids
    ? and(inArray(whatsappMessages.id, ids), eq(whatsappMessages.attempts, 0)) // later attempts wait for the minute job
    : sql`${whatsappMessages.updatedAt} < now() - (${whatsappMessages.attempts} * interval '2 minutes')`);
  for (;;) {
    const batch = await db.update(whatsappMessages).set({ status: 'SENDING', attempts: sql`${whatsappMessages.attempts} + 1`, updatedAt: sql`now()` })
      .where(inArray(whatsappMessages.id, db.select({ id: whatsappMessages.id }).from(whatsappMessages).where(claimable).limit(20).for('update', { skipLocked: true })))
      .returning();
    if (batch.length === 0) return;
    const names = new Map((await db.select({ id: users.id, name: users.fullName }).from(users).where(inArray(users.id, batch.map((m) => m.userId!)))).map((u) => [u.id, u.name]));
    await Promise.all(batch.map(async (m) => {
      const c = cfg();
      const params = [clean(names.get(m.userId!) ?? 'there', 60), clean(m.title, 100), clean(m.body, 650)];
      const r = await post({ to: `91${m.phone}`, type: 'template', template: { name: c.template, language: { code: c.language }, components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] } });
      await db.update(whatsappMessages).set(r.id
        ? { status: 'SENT', waMessageId: r.id, error: null, updatedAt: sql`now()` }
        : { status: r.retry && m.attempts < MAX_ATTEMPTS ? 'QUEUED' : 'FAILED', error: r.error, updatedAt: sql`now()` }).where(eq(whatsappMessages.id, m.id));
    }));
  }
}

/** A crash mid-send leaves SENDING behind. Not resent, because it may have gone out. */
export const failStuckMessages = () => db.update(whatsappMessages).set({ status: 'FAILED', error: 'Interrupted while sending. It may or may not have arrived.', updatedAt: sql`now()` })
  .where(and(eq(whatsappMessages.status, 'SENDING'), lt(whatsappMessages.updatedAt, sql`now() - interval '10 minutes'`)));

/** Plain reply. Meta allows these only within 24 hours of the person writing to us. */
export const replyWhatsApp = (waPhone: string, body: string) => post({ to: waPhone, type: 'text', text: { body } });
