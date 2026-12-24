import { createHmac, timingSafeEqual } from 'crypto';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../shared/db';
import { batchStudents, batches, students, users, whatsappContacts, whatsappMessages } from '../../shared/schema';
import { replyWhatsApp } from '../../shared/whatsapp';
import { addDoubt } from '../../scheduling-service/src/doubtControllers';

export const verifyWhatsAppWebhook = ({ query, set }: any) => {
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && query['hub.mode'] === 'subscribe' && query['hub.verify_token'] === token) return new Response(String(query['hub.challenge'] ?? ''));
  set.status = 403;
  return 'Forbidden';
};

function signedByMeta(raw: string, header: string | undefined): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(raw, 'utf8').digest('hex')}`), got = Buffer.from(header);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

// Updates can arrive out of order; a message never moves backwards.
const EARLIER: Record<string, string[]> = { sent: ['SENDING'], delivered: ['SENDING', 'SENT'], read: ['SENDING', 'SENT', 'DELIVERED'], failed: ['SENDING', 'SENT'] };

export async function handleWhatsAppWebhook({ body, headers, set }: any) {
  if (typeof body !== 'string' || !signedByMeta(body, headers['x-hub-signature-256'])) { set.status = 401; return 'Unauthorized'; }
  const changes = (JSON.parse(body).entry ?? []).flatMap((e: any) => e.changes ?? []).map((c: any) => c.value ?? {});
  for (const value of changes) {
    // One Meta number per institute: ignore events for any other number on the same app.
    if (value.metadata?.phone_number_id !== process.env.WHATSAPP_PHONE_NUMBER_ID) continue;
    for (const s of value.statuses ?? []) {
      if (!EARLIER[s.status]) continue;
      const e = s.errors?.[0];
      await db.update(whatsappMessages).set({ status: s.status.toUpperCase(), error: e ? `${e.code}: ${e.error_data?.details || e.title}` : null, updatedAt: sql`now()` })
        .where(and(eq(whatsappMessages.waMessageId, s.id), inArray(whatsappMessages.status, EARLIER[s.status])));
    }
    for (const m of value.messages ?? []) {
      const text = m.type === 'text' ? String(m.text?.body ?? '').trim() : '', from = String(m.from ?? '');
      const [fresh] = await db.insert(whatsappMessages).values({ direction: 'IN', phone: from.slice(-10), type: 'INCOMING', title: 'Received', body: text.slice(0, 4000) || `[${m.type}]`, status: 'RECEIVED', waMessageId: m.id }).onConflictDoNothing().returning();
      if (!fresh) continue; // Meta repeats a webhook until it gets a 200
      try { const reply = await handleMessage(from.slice(-10), text, fresh.id); if (reply) await replyWhatsApp(from, reply); } catch (err) { console.error('[WhatsApp webhook] message failed:', err); }
    }
  }
  return 'OK';
}

async function handleMessage(phone: string, text: string, messageId: string): Promise<string | null> {
  const contacts = await db.select({ userId: whatsappContacts.userId }).from(whatsappContacts).where(eq(whatsappContacts.phone, phone));
  if (contacts.length === 0) return null; // not one of our people
  const word = text.toUpperCase();
  if (word === 'STOP' || word === 'START') {
    await db.update(whatsappContacts).set({ optedIn: word === 'START', source: 'WHATSAPP', updatedAt: new Date() }).where(eq(whatsappContacts.phone, phone));
    return word === 'STOP' ? 'You will not get any more SRCC messages here. Reply START to turn them back on.' : 'SRCC messages are on. Reply STOP at any time to turn them off.';
  }
  const HELP = 'To ask a doubt, send DOUBT followed by your question. Reply STOP to turn messages off.';
  const question = /^doubt\b[\s:,-]*([\s\S]*)$/i.exec(text)?.[1].trim();
  if (question === undefined) return HELP;
  if (question.length < 5) return HELP;
  const learners = await db.select({ id: students.id }).from(students).innerJoin(users, eq(students.id, users.id))
    .where(and(inArray(students.id, contacts.map((c) => c.userId)), isNull(users.deletedAt), eq(users.isBanned, false)));
  if (learners.length !== 1) return 'Please ask your doubt in the SRCC student portal.';
  await db.update(whatsappMessages).set({ userId: learners[0].id }).where(eq(whatsappMessages.id, messageId));
  const mine = await db.select({ id: batches.id, name: batches.name, subject: batches.subject, teacherId: batches.teacherId }).from(batchStudents)
    .innerJoin(batches, eq(batchStudents.batchId, batches.id)).where(and(eq(batchStudents.studentId, learners[0].id), eq(batches.isDeleted, false)));
  const named = mine.filter((b) => question.toLowerCase().startsWith(b.subject.toLowerCase()) || question.toLowerCase().startsWith(b.name.toLowerCase()));
  const batch = mine.length === 1 ? mine[0] : named.length === 1 ? named[0] : null;
  if (!batch) return mine.length === 0 ? 'You are not in a batch yet, so there is no teacher to send this to.' : `Which subject? Send DOUBT, then the subject, then your question. Your subjects: ${[...new Set(mine.map((b) => b.subject))].join(', ')}.`;
  await addDoubt({ studentId: learners[0].id, batch, question: question.slice(0, 2000) });
  return `Your doubt was sent to your ${batch.subject} teacher. The answer will come here and in the portal.`;
}
