import { db } from '../../shared/db';
import {
  users, students, teachers, admins,
  batchStudents,
  adminBroadcasts,
} from '../../shared/schema';
import { eq, and, inArray, ilike, desc } from 'drizzle-orm';
import { requireAdmin } from './authHelpers';
import { createBulkNotifications, createAuditLog } from '../../shared/notificationHelper';

type TargetRole = 'STUDENT' | 'TEACHER' | 'ADMIN';
type Channel = 'IN_APP' | 'EMAIL';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

// Fail-open: a typo'd/unknown {{var}} renders as empty rather than breaking
// the whole send for every recipient.
function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key) => vars[key] ?? '');
}

interface RecipientRow {
  id: string;
  name: string;
  email: string;
  extra: Record<string, string>;
}

// TODO(cohort-rework fork): grade/city filtering used to join through
// studentPreferences, deleted in the bundle/demo removal pass (profile fields
// dropped entirely, not relocated). Only the batchId filter survives here -
// re-add grade/cohort filtering once the new enrollment model has a home for it.
async function resolveStudentRecipients(filters: { batchId?: string }): Promise<RecipientRow[]> {
  let studentIds: string[] | null = null;
  if (filters.batchId) {
    const rows = await db.select({ studentId: batchStudents.studentId }).from(batchStudents).where(eq(batchStudents.batchId, filters.batchId));
    studentIds = rows.map((r) => r.studentId);
    if (studentIds.length === 0) return [];
  }

  const query = db.select({
    id: students.id,
    name: users.fullName,
    email: users.email,
  })
    .from(students)
    .innerJoin(users, eq(users.id, students.id));

  const rows = studentIds ? await query.where(inArray(students.id, studentIds)) : await query;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    extra: {},
  }));
}

async function resolveTeacherRecipients(filters: { city?: string; subject?: string }): Promise<RecipientRow[]> {
  const conditions = [];
  if (filters.city) conditions.push(ilike(teachers.location, `%${filters.city}%`));

  const query = db.select({
    id: teachers.id,
    name: users.fullName,
    email: users.email,
    subjectsTaught: teachers.subjectsTaught,
  }).from(teachers).innerJoin(users, eq(users.id, teachers.id));

  const rows = conditions.length > 0 ? await query.where(and(...conditions)) : await query;

  const filtered = filters.subject
    ? rows.filter((r) => safeJsonParse<string[]>(r.subjectsTaught, []).some((s) => s.toLowerCase() === filters.subject!.toLowerCase()))
    : rows;

  return filtered.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    extra: { subjects: safeJsonParse<string[]>(r.subjectsTaught, []).join(', ') },
  }));
}

async function resolveAdminRecipients(): Promise<RecipientRow[]> {
  const rows = await db.select({ id: admins.id, name: users.fullName, email: users.email })
    .from(admins).innerJoin(users, eq(users.id, admins.id));
  return rows.map((r) => ({ id: r.id, name: r.name, email: r.email, extra: {} }));
}

async function resolveRecipients(role: TargetRole, filters: Record<string, string>): Promise<RecipientRow[]> {
  switch (role) {
    case 'STUDENT': return resolveStudentRecipients(filters);
    case 'TEACHER': return resolveTeacherRecipients(filters);
    case 'ADMIN': return resolveAdminRecipients();
  }
}

// Recipient picker for the admin Compose screen - role + optional filters,
// returns the matching people (not yet narrowed to a selection).
export async function getBroadcastRecipients({ query, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const role = query.role as TargetRole;
    if (!role || !['STUDENT', 'TEACHER', 'ADMIN'].includes(role)) {
      set.status = 400;
      return { success: false, error: 'A valid role (STUDENT/TEACHER/ADMIN) is required.' };
    }
    const filters: Record<string, string> = {};
    if (query.city) filters.city = query.city;
    if (query.grade) filters.grade = query.grade;
    if (query.batchId) filters.batchId = query.batchId;
    if (query.subject) filters.subject = query.subject;

    const recipients = await resolveRecipients(role, filters);
    return { success: true, recipients };
  } catch (err: any) {
    console.error('getBroadcastRecipients Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Variables available per role, resolved server-side per recipient before
// send - kept in sync with resolveStudentRecipients/resolveTeacherRecipients'
// `extra` fields above.
function buildVars(role: TargetRole, recipient: RecipientRow): Record<string, string> {
  return { name: recipient.name, email: recipient.email, ...recipient.extra };
}

export async function sendBroadcast({ body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const {
      subject, messageTemplate, targetRole, filters, recipientUserIds,
      channels, actionUrl, actionHighlightId,
    } = body as {
      subject: string;
      messageTemplate: string;
      targetRole: TargetRole;
      filters?: Record<string, string>;
      recipientUserIds: string[];
      channels: Channel[];
      actionUrl?: string;
      actionHighlightId?: string;
    };

    if (!subject || !messageTemplate) {
      set.status = 400;
      return { success: false, error: 'Subject and message are required.' };
    }
    if (!Array.isArray(recipientUserIds) || recipientUserIds.length === 0) {
      set.status = 400;
      return { success: false, error: 'At least one recipient is required.' };
    }
    if (!Array.isArray(channels) || channels.length === 0) {
      set.status = 400;
      return { success: false, error: 'At least one delivery channel is required.' };
    }

    // Re-resolve full recipient rows (name/email/extra) rather than trusting
    // whatever the client last fetched, so template variables are always
    // rendered from current data.
    const allForRole = await resolveRecipients(targetRole, filters || {});
    const byId = new Map(allForRole.map((r) => [r.id, r]));
    const recipients = recipientUserIds.map((id) => byId.get(id)).filter((r): r is RecipientRow => !!r);

    if (recipients.length === 0) {
      set.status = 404;
      return { success: false, error: 'None of the selected recipients could be resolved.' };
    }

    const url = actionUrl ? (actionHighlightId ? `${actionUrl}?highlight=${actionHighlightId}` : actionUrl) : undefined;

    if (channels.includes('IN_APP')) {
      const perUser = new Map(recipients.map((r) => {
        const vars = buildVars(targetRole, r);
        return [r.id, { title: renderTemplate(subject, vars), message: renderTemplate(messageTemplate, vars) }];
      }));
      await createBulkNotifications(
        recipients.map((r) => r.id),
        {
          category: 'BROADCAST',
          type: 'ADMIN_BROADCAST',
          title: subject,
          message: messageTemplate,
          metadata: url ? { url } : undefined,
        },
        perUser,
      );
    }

    if (channels.includes('EMAIL')) {
      const { sendEmail } = await import('../../shared/email/sendEmail');
      const { wantEmail } = await import('../../shared/emailPreferences');
      const wanted = new Set(await wantEmail(recipients.map((r) => r.id), 'ANNOUNCEMENTS'));
      await Promise.allSettled(recipients.filter((r) => wanted.has(r.id)).map((r) => {
        const vars = buildVars(targetRole, r);
        return sendEmail({ to: r.email, subject: renderTemplate(subject, vars), body: renderTemplate(messageTemplate, vars), fromName: 'SRCC Announcements' });
      }));
    }

    const [record] = await db.insert(adminBroadcasts).values({
      senderId: admin.id,
      subject,
      messageTemplate,
      targetRole,
      filters: filters ? JSON.stringify(filters) : null,
      recipientIds: JSON.stringify(recipients.map((r) => r.id)),
      recipientCount: recipients.length,
      channels: JSON.stringify(channels),
      actionUrl: actionUrl || null,
      actionHighlightId: actionHighlightId || null,
    }).returning();

    await createAuditLog(
      'BROADCAST_SENT',
      `Sent a "${subject}" broadcast to ${recipients.length} ${targetRole.toLowerCase()}(s).`,
      admin.id,
      { broadcastId: record.id, targetRole, recipientCount: recipients.length, channels },
    );

    return { success: true, recipientCount: recipients.length, broadcastId: record.id };
  } catch (err: any) {
    console.error('sendBroadcast Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function listBroadcasts({ query, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const page = Math.max(1, parseInt(query.page) || 1);
    const pageSize = 20;

    const rows = await db.select({
      id: adminBroadcasts.id,
      subject: adminBroadcasts.subject,
      messageTemplate: adminBroadcasts.messageTemplate,
      targetRole: adminBroadcasts.targetRole,
      recipientCount: adminBroadcasts.recipientCount,
      channels: adminBroadcasts.channels,
      actionUrl: adminBroadcasts.actionUrl,
      createdAt: adminBroadcasts.createdAt,
      senderId: adminBroadcasts.senderId,
      senderName: users.fullName,
    })
      .from(adminBroadcasts)
      .innerJoin(users, eq(users.id, adminBroadcasts.senderId))
      .orderBy(desc(adminBroadcasts.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return {
      success: true,
      broadcasts: rows.map((r) => ({ ...r, channels: safeJsonParse<string[]>(r.channels, []) })),
      page,
    };
  } catch (err: any) {
    console.error('listBroadcasts Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
