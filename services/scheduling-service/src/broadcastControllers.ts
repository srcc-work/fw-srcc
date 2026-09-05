import { db } from '../../shared/db';
import {
  users, students, teachers, parents, admins,
  studentPreferences, batches, batchStudents, parentStudentLink,
  adminBroadcasts,
} from '../../shared/schema';
import { eq, and, inArray, ilike, desc } from 'drizzle-orm';
import { requireAdmin } from './bundleControllers';
import { createBulkNotifications, createAuditLog } from '../../shared/notificationHelper';

type TargetRole = 'STUDENT' | 'TEACHER' | 'PARENT' | 'ADMIN';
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

async function resolveStudentRecipients(filters: { city?: string; grade?: string; batchId?: string }): Promise<RecipientRow[]> {
  const conditions = [];
  if (filters.city) conditions.push(ilike(studentPreferences.city, `%${filters.city}%`));
  if (filters.grade) conditions.push(eq(studentPreferences.grade, filters.grade));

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
    grade: studentPreferences.grade,
    city: studentPreferences.city,
  })
    .from(students)
    .innerJoin(users, eq(users.id, students.id))
    .leftJoin(studentPreferences, eq(studentPreferences.studentId, students.id));

  const whereClauses = [...conditions];
  if (studentIds) whereClauses.push(inArray(students.id, studentIds));

  const rows = whereClauses.length > 0 ? await query.where(and(...whereClauses)) : await query;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    extra: { grade: r.grade || '', city: r.city || '' },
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

async function resolveParentRecipients(filters: { city?: string; grade?: string }): Promise<RecipientRow[]> {
  // No student-side filter: plain parent list.
  if (!filters.city && !filters.grade) {
    const rows = await db.select({ id: parents.id, name: users.fullName, email: users.email })
      .from(parents).innerJoin(users, eq(users.id, parents.id));
    return rows.map((r) => ({ id: r.id, name: r.name, email: r.email, extra: {} }));
  }

  // Filtering parents by a student-side attribute (grade/city) means joining
  // through parentStudentLink -> studentPreferences and de-duping, since a
  // parent can be linked to more than one student.
  const conditions = [];
  if (filters.city) conditions.push(ilike(studentPreferences.city, `%${filters.city}%`));
  if (filters.grade) conditions.push(eq(studentPreferences.grade, filters.grade));

  const rows = await db.select({ id: parents.id, name: users.fullName, email: users.email })
    .from(parents)
    .innerJoin(users, eq(users.id, parents.id))
    .innerJoin(parentStudentLink, eq(parentStudentLink.parentId, parents.id))
    .innerJoin(studentPreferences, eq(studentPreferences.studentId, parentStudentLink.studentId))
    .where(and(...conditions));

  const seen = new Map<string, RecipientRow>();
  for (const r of rows) {
    if (!seen.has(r.id)) seen.set(r.id, { id: r.id, name: r.name, email: r.email, extra: {} });
  }
  return [...seen.values()];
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
    case 'PARENT': return resolveParentRecipients(filters);
    case 'ADMIN': return resolveAdminRecipients();
  }
}

// Recipient picker for the admin Compose screen — role + optional filters,
// returns the matching people (not yet narrowed to a selection).
export async function getBroadcastRecipients({ query, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const role = query.role as TargetRole;
    if (!role || !['STUDENT', 'TEACHER', 'PARENT', 'ADMIN'].includes(role)) {
      set.status = 400;
      return { success: false, error: 'A valid role (STUDENT/TEACHER/PARENT/ADMIN) is required.' };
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
// send — kept in sync with resolveStudentRecipients/resolveTeacherRecipients'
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
      await Promise.allSettled(recipients.map((r) => {
        const vars = buildVars(targetRole, r);
        return sendEmail({ to: r.email, subject: renderTemplate(subject, vars), body: renderTemplate(messageTemplate, vars), fromName: 'Flextudy Announcements' });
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
