import { db } from '../../shared/db';
import { supportTickets, supportTicketMessages, users, admins, classes, batches } from '../../shared/schema';
import { eq, and, desc, inArray } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { createNotification, createBulkNotifications } from '../../shared/notificationHelper';
import { newTicketRaised, ticketReplyForRequester, ticketReplyForAdmins, ticketStatusChanged } from '../../shared/email/templates/supportTicketNotifications';

async function getAdminIds(): Promise<string[]> {
  const rows = await db.select({ id: admins.id }).from(admins);
  return rows.map((r) => r.id);
}

const VALID_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const VALID_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

function serializeTicket(t: typeof supportTickets.$inferSelect, extra: Record<string, any> = {}) {
  return {
    id: t.id,
    userId: t.userId,
    userRole: t.userRole,
    category: t.category,
    subcategory: t.subcategory,
    subject: t.subject,
    description: t.description,
    classId: t.classId,
    batchId: t.batchId,
    status: t.status,
    priority: t.priority,
    assignedAdminId: t.assignedAdminId,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    resolvedAt: t.resolvedAt,
    ...extra,
  };
}

// Teacher/student (and later parent) raises a ticket. classId/batchId are
// optional and only meaningful for certain categories, validated loosely here
// since the category/subcategory taxonomy itself lives client-side (a fixed,
// small, well-known list, not an admin-editable option table).
export async function createSupportTicket({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    if (user.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Admins raise tickets through a different flow.' };
    }
    const { category, subcategory, subject, description, classId, batchId, priority } = body;
    if (!category || !subject?.trim() || !description?.trim()) {
      set.status = 400;
      return { success: false, error: 'category, subject, and description are required.' };
    }
    if (priority && !VALID_PRIORITIES.includes(priority)) {
      set.status = 400;
      return { success: false, error: `priority must be one of: ${VALID_PRIORITIES.join(', ')}.` };
    }

    const userRole = user.roles.includes('TEACHER') ? 'TEACHER' : user.roles.includes('STUDENT') ? 'STUDENT' : user.roles.includes('PARENT') ? 'PARENT' : user.roles[0] || 'UNKNOWN';

    const [inserted] = await db.insert(supportTickets).values({
      userId: user.id,
      userRole,
      category,
      subcategory: subcategory || null,
      subject: subject.trim(),
      description: description.trim(),
      classId: classId || null,
      batchId: batchId || null,
      priority: priority || 'medium',
    }).returning();

    try {
      const adminIds = await getAdminIds();
      await createBulkNotifications(adminIds, {
        category: 'SYSTEM',
        type: 'NEW_SUPPORT_TICKET',
        title: 'New support ticket',
        message: newTicketRaised(user.fullName || user.email, userRole, subject.trim()),
        metadata: { ticketId: inserted.id },
        email: true,
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify admins of new ticket:', e);
    }

    return { success: true, ticket: serializeTicket(inserted) };
  } catch (err: any) {
    console.error('createSupportTicket Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// The requester's own ticket list (any non-admin role).
export async function getMySupportTickets({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select().from(supportTickets)
      .where(eq(supportTickets.userId, user.id))
      .orderBy(desc(supportTickets.createdAt));
    return { success: true, tickets: rows.map((t) => serializeTicket(t)) };
  } catch (err: any) {
    console.error('getMySupportTickets Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Ticket detail + thread — owner or any admin.
export async function getSupportTicketDetail({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select().from(supportTickets).where(eq(supportTickets.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Ticket not found.' }; }
    const ticket = rows[0];
    const isAdmin = user.roles.includes('ADMIN');
    if (!isAdmin && ticket.userId !== user.id) {
      set.status = 403;
      return { success: false, error: 'Forbidden: not your ticket.' };
    }

    const [requester] = await db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users).where(eq(users.id, ticket.userId)).limit(1);
    let classInfo: any = null;
    if (ticket.classId) {
      const [c] = await db.select({ id: classes.id, title: classes.title }).from(classes).where(eq(classes.id, ticket.classId)).limit(1);
      classInfo = c || null;
    }
    let batchInfo: any = null;
    if (ticket.batchId) {
      const [b] = await db.select({ id: batches.id, name: batches.name }).from(batches).where(eq(batches.id, ticket.batchId)).limit(1);
      batchInfo = b || null;
    }

    const messageRows = await db.select().from(supportTicketMessages)
      .where(eq(supportTicketMessages.ticketId, ticket.id))
      .orderBy(supportTicketMessages.createdAt);
    const senderIds = Array.from(new Set(messageRows.map((m) => m.senderId)));
    const senderRows = senderIds.length > 0
      ? await db.select({ id: users.id, fullName: users.fullName }).from(users).where(inArray(users.id, senderIds))
      : [];
    const senderNameById = new Map(senderRows.map((s) => [s.id, s.fullName]));

    return {
      success: true,
      ticket: serializeTicket(ticket, {
        requesterName: requester?.fullName || 'Unknown',
        requesterEmail: requester?.email || '',
        classInfo,
        batchInfo,
      }),
      messages: messageRows.map((m) => ({
        id: m.id,
        senderId: m.senderId,
        senderName: senderNameById.get(m.senderId) || 'Unknown',
        senderRole: m.senderRole,
        message: m.message,
        createdAt: m.createdAt,
      })),
    };
  } catch (err: any) {
    console.error('getSupportTicketDetail Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Reply — owner or admin. Notifies the "other side": admin reply notifies the
// requester, requester reply notifies every admin (mirrors chat's model).
export async function addSupportTicketMessage({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const rows = await db.select().from(supportTickets).where(eq(supportTickets.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Ticket not found.' }; }
    const ticket = rows[0];
    const isAdmin = user.roles.includes('ADMIN');
    if (!isAdmin && ticket.userId !== user.id) {
      set.status = 403;
      return { success: false, error: 'Forbidden: not your ticket.' };
    }
    const message = (body?.message || '').trim();
    if (!message) { set.status = 400; return { success: false, error: 'message is required.' }; }

    const [inserted] = await db.insert(supportTicketMessages).values({
      ticketId: ticket.id,
      senderId: user.id,
      senderRole: isAdmin ? 'ADMIN' : ticket.userRole,
      message,
    }).returning();

    await db.update(supportTickets).set({ updatedAt: new Date() }).where(eq(supportTickets.id, ticket.id));

    try {
      if (isAdmin) {
        await createNotification({
          userId: ticket.userId,
          category: 'SYSTEM',
          type: 'SUPPORT_TICKET_REPLY',
          title: 'Support replied to your ticket',
          message: ticketReplyForRequester(ticket.subject),
          metadata: { ticketId: ticket.id },
          email: true,
        });
      } else {
        const adminIds = await getAdminIds();
        await createBulkNotifications(adminIds, {
          category: 'SYSTEM',
          type: 'SUPPORT_TICKET_REPLY',
          title: 'New reply on a support ticket',
          message: ticketReplyForAdmins(ticket.subject),
          metadata: { ticketId: ticket.id },
        });
      }
    } catch (e) {
      console.warn('[Notify] Failed to notify on ticket reply:', e);
    }

    return { success: true, message: { id: inserted.id, senderId: inserted.senderId, senderRole: inserted.senderRole, message: inserted.message, createdAt: inserted.createdAt } };
  } catch (err: any) {
    console.error('addSupportTicketMessage Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// --- Admin ---------------------------------------------------------------------------

async function requireAdmin(headers: any) {
  const admin = await verifyToken(headers['authorization']);
  if (!admin.roles.includes('ADMIN')) {
    const err: any = new Error('Forbidden: Admin only.');
    err.forbidden = true;
    throw err;
  }
  return admin;
}

export async function getSupportTicketsAdmin({ query, headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
    const filtered = query?.status ? rows.filter((t) => t.status === query.status) : rows;

    const userIds = Array.from(new Set(filtered.map((t) => t.userId)));
    const userRows = userIds.length > 0
      ? await db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users).where(inArray(users.id, userIds))
      : [];
    const userById = new Map(userRows.map((u) => [u.id, u]));

    return {
      success: true,
      tickets: filtered.map((t) => serializeTicket(t, {
        requesterName: userById.get(t.userId)?.fullName || 'Unknown',
        requesterEmail: userById.get(t.userId)?.email || '',
      })),
    };
  } catch (err: any) {
    console.error('getSupportTicketsAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Sidebar badge — count of tickets not yet resolved/closed.
export async function getSupportTicketsCountAdmin({ headers, set }: any) {
  try {
    await requireAdmin(headers);
    const rows = await db.select({ status: supportTickets.status }).from(supportTickets);
    const open = rows.filter((r) => r.status === 'open' || r.status === 'in_progress').length;
    return { success: true, open, total: rows.length };
  } catch (err: any) {
    console.error('getSupportTicketsCountAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function updateSupportTicketAdmin({ params, body, headers, set }: any) {
  try {
    const admin = await requireAdmin(headers);
    const rows = await db.select().from(supportTickets).where(eq(supportTickets.id, params.id)).limit(1);
    if (rows.length === 0) { set.status = 404; return { success: false, error: 'Ticket not found.' }; }
    const ticket = rows[0];

    const { status, priority, assignedAdminId } = body;
    const values: Record<string, any> = { updatedAt: new Date() };
    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) { set.status = 400; return { success: false, error: `status must be one of: ${VALID_STATUSES.join(', ')}.` }; }
      values.status = status;
      if (status === 'resolved' || status === 'closed') values.resolvedAt = new Date();
    }
    if (priority !== undefined) {
      if (!VALID_PRIORITIES.includes(priority)) { set.status = 400; return { success: false, error: `priority must be one of: ${VALID_PRIORITIES.join(', ')}.` }; }
      values.priority = priority;
    }
    if (assignedAdminId !== undefined) {
      values.assignedAdminId = assignedAdminId || null;
    }

    const [updated] = await db.update(supportTickets).set(values).where(eq(supportTickets.id, ticket.id)).returning();

    if (status && status !== ticket.status && (status === 'resolved' || status === 'closed')) {
      try {
        await createNotification({
          userId: ticket.userId,
          category: 'SYSTEM',
          type: 'SUPPORT_TICKET_REPLY',
          title: `Your ticket was ${status}`,
          message: ticketStatusChanged(ticket.subject, status, admin.fullName || 'support'),
          metadata: { ticketId: ticket.id },
          email: true,
        });
      } catch (e) {
        console.warn('[Notify] Failed to notify requester of ticket resolution:', e);
      }
    }

    return { success: true, ticket: serializeTicket(updated) };
  } catch (err: any) {
    console.error('updateSupportTicketAdmin Error:', err);
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
