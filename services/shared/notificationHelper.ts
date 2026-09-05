import { db } from './db';
import { notifications, auditLogs, auditLogActionEnum, admins, users, parentStudentLink } from './schema';
import { redis } from './redis';
import { eq, inArray } from 'drizzle-orm';
import { sendEmail } from './email/sendEmail';
import { sendGroupedPush, deriveGroupKey } from './pushService';

export type NotificationCategory = 'CLASS' | 'BATCH' | 'EXAM' | 'ENROLLMENT' | 'SYSTEM' | 'CHAT' | 'SCHEDULE' | 'BROADCAST';

interface NotificationParams {
  userId: string;
  category: NotificationCategory;
  type: string;
  title: string;
  message: string;
  metadata?: Record<string, any>;
  // When true, also (mock-)emails the recipient the same title/message. Opt-in
  // per call site rather than automatic for every notification, so routine/
  // high-frequency events (chat messages, "class starting soon" reminders)
  // don't imply email noise once a real provider is wired up later — only set
  // this for genuinely email-worthy events (new registration, payment,
  // integrity alert, admin-facing alerts, etc).
  email?: boolean;
}

// Varies the email's sender display name per notification category so a
// recipient can tell what kind of update it is before opening it — mirrors
// deriveGroupKey's per-category treatment on the push side.
const CATEGORY_SENDER_NAMES: Record<NotificationCategory, string> = {
  CLASS: 'Flextudy Classes',
  SCHEDULE: 'Flextudy Classes',
  EXAM: 'Flextudy Exams',
  BATCH: 'Flextudy Enrollment',
  ENROLLMENT: 'Flextudy Enrollment',
  SYSTEM: 'Flextudy Alerts',
  CHAT: 'Flextudy Messages',
  BROADCAST: 'Flextudy Announcements',
};

async function emailRecipients(userIds: string[], subject: string, body: string, category: NotificationCategory): Promise<void> {
  if (userIds.length === 0) return;
  try {
    const rows = await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, userIds));
    const fromName = CATEGORY_SENDER_NAMES[category];
    await Promise.allSettled(rows.map(r => sendEmail({ to: r.email, subject, body, fromName })));
  } catch (err: any) {
    console.error('[NotificationHelper] Failed to resolve recipient emails:', err.message);
  }
}

/**
 * Create a single notification for a user.
 * Persists to DB and publishes to Redis for real-time delivery.
 */
export async function createNotification(params: NotificationParams): Promise<void> {
  try {
    const [inserted] = await db.insert(notifications).values({
      userId: params.userId,
      category: params.category,
      type: params.type,
      title: params.title,
      message: params.message,
      metadata: params.metadata ? JSON.stringify(params.metadata) : null,
    }).returning();

    // Publish to Redis for real-time WebSocket delivery
    const payload = JSON.stringify({
      type: 'notification',
      notification: {
        id: inserted.id,
        category: params.category,
        type: params.type,
        title: params.title,
        message: params.message,
        metadata: params.metadata || null,
        read: false,
        createdAt: inserted.createdAt.toISOString(),
      }
    });

    await redis.publish(`notifications:${params.userId}`, payload);

    const groupKey = deriveGroupKey(params.category, params.type, params.metadata ?? null);
    await sendGroupedPush(
      [{ userId: params.userId, title: params.title, body: params.message }],
      { category: params.category, groupKey },
      { notificationId: inserted.id, ...(params.metadata ?? {}) },
    );

    if (params.email) {
      await emailRecipients([params.userId], params.title, params.message, params.category);
    }
  } catch (err: any) {
    console.error(`[NotificationHelper] Failed to create notification for ${params.userId}:`, err.message);
  }
}

/**
 * Create notifications for multiple users at once.
 * Efficient bulk insert + individual Redis publishes.
 *
 * `perUser` lets a caller override title/message per recipient (e.g. a
 * templated broadcast rendered with each recipient's own name) while still
 * getting one bulk insert + shared category/type/metadata/email behavior.
 * Falls back to the shared `params.title`/`params.message` for any userId
 * not present in the map, so existing call sites (which never pass this)
 * are completely unaffected.
 */
export async function createBulkNotifications(
  userIds: string[],
  params: Omit<NotificationParams, 'userId'>,
  perUser?: Map<string, { title: string; message: string }>
): Promise<void> {
  if (userIds.length === 0) return;

  // Deduplicate user IDs
  const uniqueIds = [...new Set(userIds)];

  try {
    const rows = uniqueIds.map(userId => {
      const override = perUser?.get(userId);
      return {
        userId,
        category: params.category,
        type: params.type,
        title: override?.title ?? params.title,
        message: override?.message ?? params.message,
        metadata: params.metadata ? JSON.stringify(params.metadata) : null,
      };
    });

    const inserted = await db.insert(notifications).values(rows).returning();

    // Publish to Redis for each recipient
    const publishPromises = inserted.map(row => {
      const payload = JSON.stringify({
        type: 'notification',
        notification: {
          id: row.id,
          category: params.category,
          type: params.type,
          title: row.title,
          message: row.message,
          metadata: params.metadata || null,
          read: false,
          createdAt: row.createdAt.toISOString(),
        }
      });
      return redis.publish(`notifications:${row.userId}`, payload);
    });

    await Promise.allSettled(publishPromises);

    const groupKey = deriveGroupKey(params.category, params.type, params.metadata ?? null);
    await sendGroupedPush(
      inserted.map(row => ({ userId: row.userId, title: row.title, body: row.message })),
      { category: params.category, groupKey },
      { ...(params.metadata ?? {}) },
    );

    if (params.email) {
      if (perUser) {
        // Per-recipient rendered text — email each recipient their own copy
        // rather than the shared emailRecipients() blast.
        const emailRows = await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, uniqueIds));
        const fromName = CATEGORY_SENDER_NAMES[params.category];
        await Promise.allSettled(emailRows.map(r => {
          const override = perUser.get(r.id);
          return sendEmail({ to: r.email, subject: override?.title ?? params.title, body: override?.message ?? params.message, fromName });
        }));
      } else {
        await emailRecipients(uniqueIds, params.title, params.message, params.category);
      }
    }
  } catch (err: any) {
    console.error(`[NotificationHelper] Failed to create bulk notifications:`, err.message);
  }
}

// Resolves every parent linked to a student — a student can have more than one
// (e.g. both parents connected via the QR flow), so this always returns an array.
async function getLinkedParentIds(studentId: string): Promise<string[]> {
  const rows = await db.select({ parentId: parentStudentLink.parentId })
    .from(parentStudentLink)
    .where(eq(parentStudentLink.studentId, studentId));
  return rows.map((r) => r.parentId);
}

/**
 * Notifies a student AND every parent linked to them with the same message —
 * the single fan-out point for "something happened to/for this student that
 * their parent should also know about" (class started, exam submitted, batch
 * assigned, purchase completed, etc). Most of this codebase's ~60
 * notification call sites only ever notified the student directly; this
 * exists so new/updated call sites don't have to hand-roll the parent lookup
 * each time. Pass `studentMessage`/`parentMessage` when the wording should
 * differ (e.g. "Your test was submitted" vs "<Name>'s test was submitted"),
 * or a single `message` when the same text works for both.
 */
export async function notifyStudentAndParents(
  studentId: string,
  params: Omit<NotificationParams, 'userId' | 'message'> & {
    message?: string;
    studentMessage?: string;
    parentMessage?: string;
  },
): Promise<void> {
  const { studentMessage, parentMessage, message, ...rest } = params;
  const studentText = studentMessage ?? message;
  const parentText = parentMessage ?? message;

  if (studentText) {
    await createNotification({ ...rest, userId: studentId, message: studentText });
  }
  if (parentText) {
    const parentIds = await getLinkedParentIds(studentId);
    if (parentIds.length > 0) {
      await createBulkNotifications(parentIds, { ...rest, message: parentText });
    }
  }
}

/**
 * Creates an audit log and notifies all admins.
 */
export async function createAuditLog(
  action: 'USER_REGISTERED' | 'BATCH_CREATED' | 'CLASS_CREATED' | 'EXAM_SUBMITTED' | 'SYSTEM_EVENT' | 'USER_SUSPENDED' | 'USER_BANNED' | 'USER_REINSTATED' | 'CLASS_TERMINATED_BY_ADMIN' | 'MAINTENANCE_MODE_TOGGLED' | 'PRELAUNCH_MODE_TOGGLED' | 'PRELAUNCH_USERS_NOTIFIED' | 'BROADCAST_SENT',
  message: string,
  userId: string | null = null,
  metadata?: Record<string, any>
): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      action,
      message,
      metadata: metadata ? JSON.stringify(metadata) : null,
      userId
    });

    // Notify all admins
    const adminUsers = await db.select({ id: admins.id }).from(admins);
    const adminIds = adminUsers.map(a => a.id);

    await createBulkNotifications(adminIds, {
      category: 'SYSTEM',
      type: 'AUDIT_LOG',
      title: 'New System Event',
      message,
      metadata: { action, ...metadata }
    });
  } catch (err: any) {
    console.error(`[NotificationHelper] Failed to create audit log:`, err.message);
  }
}
