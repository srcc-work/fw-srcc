import { db } from '../../shared/db';
import { inboxConversations, inboxParticipants, inboxMessages, users, admins, teachers, students } from '../../shared/schema';
import { eq, and, or, desc, ilike, sql, lt } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { redis } from '../../shared/redis';
import { createBulkNotifications } from '../../shared/notificationHelper';
import { clearPushGroup } from '../../shared/pushService';
import { signAvatarUrls, signRecordingUrl, generateUploadUrl } from '../../shared/storageUrl';

// Helper to get origin from headers for role resolution
function getOrigin(headers: any): string {
  return headers['origin'] || headers['referer'] || '';
}

// Same allowlist/shape as the classroom chat's attachments (ws-handler.ts's
// validateAttachment, classroom-controllers.ts's generateChatAttachmentUploadUrl)
// - duplicated rather than shared, matching this codebase's existing
// per-controller-file convention (no shared home for either yet).
const ATTACHMENT_EXTENSIONS: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};
const ATTACHMENT_MIME_ALLOWLIST = new Set(Object.values(ATTACHMENT_EXTENSIONS));
const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

function validateAttachment(raw: any): { path: string; fileName: string; fileType: string; fileSize: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const { path, fileName, fileType, fileSize } = raw;
  if (typeof path !== 'string' || !path.includes('inbox-attachments/')) return null;
  if (typeof fileName !== 'string' || fileName.length === 0 || fileName.length > 200) return null;
  if (typeof fileType !== 'string' || !ATTACHMENT_MIME_ALLOWLIST.has(fileType)) return null;
  if (typeof fileSize !== 'number' || fileSize <= 0 || fileSize > ATTACHMENT_MAX_BYTES) return null;
  return { path, fileName, fileType, fileSize };
}

// Attachment content is stored as raw object `path` (private bucket) - sign a
// fresh short-lived URL into it whenever it's actually sent to a client.
async function signAttachmentContent(content: string): Promise<string> {
  try {
    const parsed = JSON.parse(content);
    if (parsed && parsed.__attachment && typeof parsed.path === 'string') {
      return JSON.stringify({ ...parsed, url: await signRecordingUrl(parsed.path) });
    }
  } catch {}
  return content;
}

export async function generateInboxAttachmentUploadUrl({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization'], getOrigin(headers));
    const p = await db.select().from(inboxParticipants)
      .where(and(eq(inboxParticipants.conversationId, params.id), eq(inboxParticipants.userId, user.id)))
      .limit(1);
    if (p.length === 0) {
      set.status = 403; return { success: false, error: 'Forbidden' };
    }

    const fileName: string = body?.fileName || '';
    const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
    const expectedMime = ATTACHMENT_EXTENSIONS[ext];
    if (!expectedMime) {
      set.status = 400;
      return { success: false, error: 'Unsupported file type. Allowed: PDF, DOC/DOCX, PNG, JPG, WEBP, GIF.' };
    }
    if (body?.fileType && body.fileType !== expectedMime) {
      set.status = 400;
      return { success: false, error: 'File type does not match its extension.' };
    }

    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-150);
    const result = await generateUploadUrl(safeName, 'inbox-attachments');
    if (!result) {
      set.status = 500;
      return { success: false, error: 'Failed to generate upload URL.' };
    }
    return { success: true, uploadUrl: result.signedUrl, path: result.path };
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message };
  }
}

export async function getConversations({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization'], getOrigin(headers));
    // Real DB role membership, not the origin-derived activeRole - see the
    // comment in searchUsers() for why.
    const isAdmin = user.roles.includes('ADMIN');
    const isTeacher = !isAdmin && user.roles.includes('TEACHER');
    const isStudentOnly = !isAdmin && !isTeacher && user.roles.includes('STUDENT');

    // Get all conversations the user is a part of
    const userConvs = await db.select({
      conversationId: inboxParticipants.conversationId,
      lastReadAt: inboxParticipants.lastReadAt
    })
    .from(inboxParticipants)
    .where(eq(inboxParticipants.userId, user.id));

    if (userConvs.length === 0) {
      return { success: true, conversations: [] };
    }

    const convIds = userConvs.map(c => c.conversationId);

    // Fetch conversation details
    const convDetails = await db.select()
      .from(inboxConversations)
      .where(sql`${inboxConversations.id} IN ${convIds}`);

    // Fetch latest message for each
    const latestMessages = await db.select({
      id: inboxMessages.id,
      conversationId: inboxMessages.conversationId,
      senderId: inboxMessages.senderId,
      content: inboxMessages.content,
      createdAt: inboxMessages.createdAt,
      senderName: users.fullName
    })
    .from(inboxMessages)
    .leftJoin(users, eq(inboxMessages.senderId, users.id))
    .where(sql`${inboxMessages.conversationId} IN ${convIds}`)
    .orderBy(desc(inboxMessages.createdAt));

    // Group latest message (first one per conversation since it's ordered by desc)
    const latestMsgMap = new Map();
    latestMessages.forEach(msg => {
      if (!latestMsgMap.has(msg.conversationId)) {
        latestMsgMap.set(msg.conversationId, msg);
      }
    });

    // Fetch other participants for naming DMs
    const allParticipantsRaw = await db.select({
      conversationId: inboxParticipants.conversationId,
      userId: users.id,
      fullName: users.fullName,
      avatarUrl: users.avatarUrl,
    })
    .from(inboxParticipants)
    .innerJoin(users, eq(inboxParticipants.userId, users.id))
    .where(sql`${inboxParticipants.conversationId} IN ${convIds}`);
    const allParticipants = await signAvatarUrls(allParticipantsRaw);

    // So the UI can badge admin senders/counterparts distinctly in a DM, and
    // label every DM's counterpart role (Teacher/Student/Admin Team) -
    // role isn't a column on `users`, it's determined by table membership,
    // same pattern as everywhere else in this codebase.
    const participantIds = Array.from(new Set(allParticipants.map(p => p.userId)));
    const [adminRows, teacherRows, studentRows] = participantIds.length > 0
      ? await Promise.all([
          db.select({ id: admins.id }).from(admins).where(sql`${admins.id} IN ${participantIds}`),
          db.select({ id: teachers.id }).from(teachers).where(sql`${teachers.id} IN ${participantIds}`),
          db.select({ id: students.id }).from(students).where(sql`${students.id} IN ${participantIds}`),
        ])
      : [[], [], []];
    const adminIds = new Set(adminRows.map(a => a.id));
    const teacherIds = new Set(teacherRows.map(t => t.id));
    const studentIds = new Set(studentRows.map(s => s.id));

    function roleLabel(userId: string): string | null {
      if (adminIds.has(userId)) return 'ADMIN';
      if (teacherIds.has(userId)) return 'TEACHER';
      if (studentIds.has(userId)) return 'STUDENT';
      return null;
    }

    // Pre-compute allowed participant IDs for role-based filtering (used for both tagged and legacy convs)
    let allowedParticipantIds: Set<string> | null = null; // null = no restriction (ADMIN)
    if (isTeacher) {
      const authRows = await db.execute(sql`
        SELECT DISTINCT bs.student_id FROM batches b
        JOIN batch_students bs ON b.id = bs.batch_id
        WHERE b.teacher_id = ${user.id}
      `);
      allowedParticipantIds = new Set(authRows.map((r: any) => r.student_id));
    } else if (isStudentOnly) {
      const authRows = await db.execute(sql`
        SELECT DISTINCT b.teacher_id FROM batches b
        JOIN batch_students bs ON b.id = bs.batch_id
        WHERE bs.student_id = ${user.id}
      `);
      allowedParticipantIds = new Set(authRows.map((r: any) => r.teacher_id));
    }

    const result = convDetails
      .filter(conv => {
        // NOTE: this used to also filter out any conversation whose stored
        // metadata.portalRole (the ROLE OF WHOEVER CREATED IT) didn't match
        // the current viewer's activeRole. That's correct in spirit (avoid a
        // multi-role user's parent-portal chat leaking into their
        // teacher-portal inbox) but wrong in practice: a DIRECT
        // teacher<->student conversation always has two DIFFERENT roles by
        // construction, so whichever side didn't create it was permanently
        // filtered out of their own inbox - the actual bug behind "teacher
        // never receives the student's message". The enrollment-based
        // allowedParticipantIds check below already provides the real access
        // control (only enrolled counterparts can see/send), so this extra
        // check was redundant even when it worked correctly.

        // For ADMIN: show all (no restriction)
        if (allowedParticipantIds === null) return true;

        // For TEACHER/STUDENT: only show DIRECT convs with enrolled counterparts
        // BATCH_GROUP convs are always allowed (they are tied to a batch)
        if (conv.type === 'BATCH_GROUP') return true;

        // DIRECT: check if the other participant is in the allowed set. Admin
        // counterparts are always allowed regardless of batch enrollment - an
        // admin-initiated DM has no teacher/student relationship to check
        // against, so without this an admin's DM was silently dropped from
        // the recipient's inbox (conversation invisible, even though the
        // message was saved and the notification fired).
        const p = allParticipants.filter(p => p.conversationId === conv.id);
        const otherParticipant = p.find(p => p.userId !== user.id);
        if (!otherParticipant) return false;
        return allowedParticipantIds!.has(otherParticipant.userId) || adminIds.has(otherParticipant.userId);
      })
      .map(conv => {
        const p = allParticipants.filter(p => p.conversationId === conv.id);
        const otherParticipants = p
          .filter(p => p.userId !== user.id)
          .map(p => ({ ...p, isAdmin: adminIds.has(p.userId) }));
        const myParticipantData = userConvs.find(c => c.conversationId === conv.id);

        let displayTitle = conv.title;
        let displayAvatar: string | null = null;

        if (conv.type === 'DIRECT' && otherParticipants.length > 0) {
          // The "Message Admin" support contact is a specific real admin
          // account under the hood (getSupportAdmin - there's no dedicated
          // system/support identity in the schema), but showing that
          // person's actual name here reads as "wrong account" to the user
          // starting a support chat. Every other DM already surfaces the
          // counterpart's role via `counterpartRole`/`isAdminCounterpart`;
          // for an admin counterpart specifically, prefer that generic label
          // as the title too instead of their personal name.
          displayTitle = otherParticipants[0].isAdmin ? 'Admin Support' : otherParticipants[0].fullName;
          displayAvatar = otherParticipants[0].avatarUrl ?? null;
        }

        const latestMsg = latestMsgMap.get(conv.id);

        let unreadCount = 0;
        if (myParticipantData && myParticipantData.lastReadAt && latestMsg) {
          const lastRead = new Date(myParticipantData.lastReadAt).getTime();
          const msgTime = new Date(latestMsg.createdAt).getTime();
          if (msgTime > lastRead && latestMsg.senderId !== user.id) unreadCount = 1;
        } else if (!myParticipantData?.lastReadAt && latestMsg) {
          if (latestMsg.senderId !== user.id) unreadCount = 1;
        }

        return {
          id: conv.id,
          type: conv.type,
          batchId: conv.batchId,
          title: displayTitle || 'Unknown Chat',
          avatarUrl: displayAvatar,
          // DIRECT convs have exactly one counterpart - surface admin status
          // at the top level so the UI can badge the conversation itself,
          // not just individual messages.
          isAdminCounterpart: conv.type === 'DIRECT' && otherParticipants.some(p => p.isAdmin),
          counterpartRole: conv.type === 'DIRECT' && otherParticipants.length > 0
            ? roleLabel(otherParticipants[0].userId)
            : null,
          lastMessage: latestMsg ? {
            content: latestMsg.content,
            senderId: latestMsg.senderId,
            senderName: latestMsg.senderName,
            isAdmin: adminIds.has(latestMsg.senderId),
            createdAt: latestMsg.createdAt
          } : null,
          unreadCount,
          participants: otherParticipants,
          updatedAt: conv.updatedAt
        };
      });

    result.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    return { success: true, conversations: result };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function createConversation({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization'], getOrigin(headers));
    const { type, participantIds, batchId, title } = body;

    // For DIRECT, check if conversation already exists
    if (type === 'DIRECT') {
      const targetId = participantIds[0];
      // Scope by real DB role membership, not the origin-header-derived
      // activeRole - see the comment in searchUsers() above for why: an admin
      // whose activeRole misresolved to the 'STUDENT' fallback would hit the
      // "must be enrolled" check below and get a 403 on every attempt to
      // start a new chat, which is exactly what "search doesn't work" looks
      // like from the UI (you can find someone, but starting the chat fails).
      const isAdmin = user.roles.includes('ADMIN');
      const isTeacher = !isAdmin && user.roles.includes('TEACHER');
      const isStudentOnly = !isAdmin && !isTeacher && user.roles.includes('STUDENT');

      // "Message Admin" (searchUsers' always-present support entry) targets
      // a real admin id - anyone can reach support, skip the batch-
      // enrollment checks below entirely (those only make sense between a
      // teacher and their own students).
      const targetIsAdmin = (await db.select({ id: admins.id }).from(admins).where(eq(admins.id, targetId)).limit(1)).length > 0;

      if (targetIsAdmin) {
        // fall through to the existing-conversation check below
      } else if (isTeacher) {
        const isAuthorized = await db.execute(sql`
          SELECT 1 FROM batches b
          LEFT JOIN batch_students bs ON b.id = bs.batch_id
          WHERE b.teacher_id = ${user.id}
            AND bs.student_id = ${targetId}
          LIMIT 1
        `);

        if (isAuthorized.length === 0) {
          set.status = 403;
          return { success: false, error: 'You can only message students enrolled in your courses.' };
        }
      } else if (isStudentOnly) {
        const isAuthorized = await db.execute(sql`
          SELECT 1 FROM batch_students bs
          JOIN batches b ON bs.batch_id = b.id
          WHERE bs.student_id = ${user.id} 
            AND b.teacher_id = ${targetId}
          LIMIT 1
        `);

        if (isAuthorized.length === 0) {
          set.status = 403;
          return { success: false, error: 'You can only message teachers of courses you are actively enrolled in.' };
        }
      }

      // simplified check:
      const existing = await db.execute(sql`
        SELECT c.id FROM inbox_conversations c
        JOIN inbox_participants p1 ON c.id = p1.conversation_id
        JOIN inbox_participants p2 ON c.id = p2.conversation_id
        WHERE c.type = 'DIRECT' AND p1.user_id = ${user.id} AND p2.user_id = ${targetId}
        LIMIT 1
      `);
      if (existing.length > 0) {
        return { success: true, conversationId: existing[0].id };
      }
    }

    // Tag the conversation with the portal role it was created from for isolation
    const activeRoleForCreate = user.activeRole || 'STUDENT';
    const convMetadata = JSON.stringify({ portalRole: activeRoleForCreate });

    const [conv] = await db.insert(inboxConversations).values({
      type,
      batchId,
      title: type === 'BATCH_GROUP' ? title : null,
      metadata: convMetadata,
    }).returning();

    const participants = new Set([user.id, ...(participantIds || [])]);
    const pRows = Array.from(participants).map(uid => ({
      conversationId: conv.id,
      userId: uid
    }));

    await db.insert(inboxParticipants).values(pRows);

    return { success: true, conversationId: conv.id };
  } catch (err: any) {
    set.status = err.message.startsWith('Unauthorized') ? 401 : 500;
    return { success: false, error: err.message };
  }
}

export async function getMessages({ params, query, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization'], getOrigin(headers));
    const { id } = params;
    const limitNum = query?.count ? parseInt(query.count, 10) : 50;
    const offsetNum = query?.offset ? parseInt(query.offset, 10) : 0;

    // Verify participation
    const p = await db.select().from(inboxParticipants)
      .where(and(eq(inboxParticipants.conversationId, id), eq(inboxParticipants.userId, user.id)))
      .limit(1);

    if (p.length === 0) {
      set.status = 403; return { success: false, error: 'Forbidden' };
    }

    const msgsRaw = await db.select({
      id: inboxMessages.id,
      content: inboxMessages.content,
      createdAt: inboxMessages.createdAt,
      senderId: users.id,
      senderName: users.fullName,
      senderAvatarUrl: users.avatarUrl
    })
    .from(inboxMessages)
    .innerJoin(users, eq(inboxMessages.senderId, users.id))
    .where(eq(inboxMessages.conversationId, id))
    .orderBy(desc(inboxMessages.createdAt))
    .limit(limitNum)
    .offset(offsetNum);

    const senderIds = Array.from(new Set(msgsRaw.map(m => m.senderId)));
    const adminRows = senderIds.length > 0
      ? await db.select({ id: admins.id }).from(admins).where(sql`${admins.id} IN ${senderIds}`)
      : [];
    const adminIds = new Set(adminRows.map(a => a.id));
    // Sign each distinct sender's avatar once, not once per message - a
    // thread commonly has many messages from the same one or two senders.
    const uniqueAvatarUrls = new Map<string, string>();
    for (const m of msgsRaw) if (m.senderAvatarUrl) uniqueAvatarUrls.set(m.senderId, m.senderAvatarUrl);
    const signedByUserId = new Map<string, string | null>();
    await Promise.all(Array.from(uniqueAvatarUrls.entries()).map(async ([uid, raw]) => {
      signedByUserId.set(uid, await signRecordingUrl(raw));
    }));
    const enriched = await Promise.all(msgsRaw.map(async (m) => ({
      ...m,
      content: await signAttachmentContent(m.content),
      senderAvatarUrl: signedByUserId.get(m.senderId) ?? null,
      isAdmin: adminIds.has(m.senderId),
    })));

    return { success: true, messages: enriched.reverse() };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function sendMessage({ params, body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization'], getOrigin(headers));
    const { id } = params;
    const { content } = body;
    const attachment = validateAttachment(body?.attachment);

    if ((!content || content.trim() === '') && !attachment) {
      set.status = 400; return { success: false, error: 'Content is required' };
    }

    // Verify participation
    const p = await db.select().from(inboxParticipants)
      .where(and(eq(inboxParticipants.conversationId, id), eq(inboxParticipants.userId, user.id)))
      .limit(1);

    if (p.length === 0) {
      set.status = 403; return { success: false, error: 'Forbidden' };
    }

    // Verify the conversation is allowed for this role (enrollment check for
    // DIRECT messages). Scoped by real DB role membership (`user.roles`), not
    // the origin-derived `activeRole` - same reasoning as createConversation
    // above: an admin whose activeRole misresolved to a portal fallback would
    // otherwise hit the enrollment check below and get a false 403.
    const isAdmin = user.roles.includes('ADMIN');
    if (!isAdmin) {
      const conv = await db.select().from(inboxConversations).where(eq(inboxConversations.id, id)).limit(1);
      if (conv.length > 0 && conv[0].type === 'DIRECT') {
        // Find the other participant
        const allConvParticipants = await db.select({ userId: inboxParticipants.userId })
          .from(inboxParticipants).where(eq(inboxParticipants.conversationId, id));
        const otherId = allConvParticipants.find(p => p.userId !== user.id)?.userId;

        // A conversation with the support admin (createConversation's
        // targetIsAdmin bypass) has no teacher/student relationship to check
        // - every message sent there was previously falling through to the
        // enrollment check and getting a false 403, which is what the
        // client's infinite send-retry loop was actually masking.
        const otherIsAdmin = otherId
          ? (await db.select({ id: admins.id }).from(admins).where(eq(admins.id, otherId)).limit(1)).length > 0
          : false;

        if (otherId && !otherIsAdmin) {
          const isTeacher = user.roles.includes('TEACHER');
          let isAllowed = false;
          if (isTeacher) {
            const check = await db.execute(sql`
              SELECT 1 FROM batches b JOIN batch_students bs ON b.id = bs.batch_id
              WHERE b.teacher_id = ${user.id} AND bs.student_id = ${otherId} LIMIT 1
            `);
            isAllowed = check.length > 0;
          } else {
            const check = await db.execute(sql`
              SELECT 1 FROM batch_students bs JOIN batches b ON bs.batch_id = b.id
              WHERE bs.student_id = ${user.id} AND b.teacher_id = ${otherId} LIMIT 1
            `);
            isAllowed = check.length > 0;
          }

          if (!isAllowed) {
            set.status = 403;
            return { success: false, error: isTeacher
              ? 'You can only message students enrolled in your courses.'
              : 'You can only message teachers of courses you are enrolled in.'
            };
          }
        }
      }
    }


    const storedContent = attachment
      ? JSON.stringify({ __attachment: true, ...attachment, text: (content || '').trim() })
      : content;

    const [msg] = await db.insert(inboxMessages).values({
      conversationId: id,
      senderId: user.id,
      content: storedContent
    }).returning();

    await db.update(inboxConversations)
      .set({ updatedAt: new Date() })
      .where(eq(inboxConversations.id, id));

    // Fetch all participants to publish via redis
    const allP = await db.select({ userId: inboxParticipants.userId })
      .from(inboxParticipants)
      .where(eq(inboxParticipants.conversationId, id));

    // AuthUser (from verifyToken) doesn't carry avatarUrl - a cheap extra
    // lookup here, so live-broadcast messages show the sender's picture
    // without every other participant needing to refetch the thread.
    const senderAvatarRow = await db.select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, user.id)).limit(1);
    const senderAvatarUrl = await signRecordingUrl(senderAvatarRow[0]?.avatarUrl);

    const messagePayload = {
      id: msg.id,
      content: await signAttachmentContent(msg.content),
      createdAt: msg.createdAt,
      senderId: user.id,
      senderName: user.fullName,
      senderAvatarUrl,
      // The sender IS the current requester, so their role is already known
      // from the verified token - no extra admins lookup needed here.
      isAdmin: user.roles.includes('ADMIN'),
    };

    const payload = JSON.stringify({
      type: 'chat_message',
      conversationId: id,
      message: messagePayload
    });

    // The message is already durably persisted above - a live-push failure
    // here must never fail the request (redis.publish() rejects immediately
    // rather than queuing/retrying, see shared/redis.ts's enableOfflineQueue:
    // false). This `await` inside the try block used to propagate straight
    // into the catch below, turning a transient Redis hiccup into a
    // `success: false` response for an already-saved message - the sender's
    // own client would then skip its optimistic append entirely, looking
    // exactly like "message never sent" even though it was in the DB the
    // whole time and every other participant would see it on next load.
    for (const part of allP) {
      // Don't need to push to self, but nice for other tabs
      try {
        await redis.publish(`chat:user:${part.userId}`, payload);
      } catch (err: any) {
        console.error(`[Redis publish failed] channel=chat:user:${part.userId}:`, err?.message);
      }
    }

    // Trigger notification for other participants
    const otherParticipantIds = allP.filter(p => p.userId !== user.id).map(p => p.userId);
    if (otherParticipantIds.length > 0) {
      // Grouping: delete older unread NEW_MESSAGE notifications from this user for this conversation
      try {
        const { sql } = await import('drizzle-orm');
        await db.execute(sql`
          DELETE FROM notifications 
          WHERE user_id IN (${sql.join(otherParticipantIds, sql`, `)})
          AND category = 'CHAT'
          AND type = 'NEW_MESSAGE'
          AND metadata IS NOT NULL
          AND CAST(metadata AS jsonb)->>'conversationId' = ${id}
          AND read = false
        `);
      } catch (err) {
        console.warn('Failed to delete old notifications', err);
      }

      const senderDisplayName = user.roles.includes('ADMIN') ? 'Admin Support' : user.fullName;
      await createBulkNotifications(otherParticipantIds, {
        category: 'CHAT',
        type: 'NEW_MESSAGE',
        title: 'New Message',
        message: `You have new messages from ${senderDisplayName}`,
        metadata: { conversationId: id, senderId: user.id }
      });
    }

    return { success: true, message: messagePayload };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function markConversationRead({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization'], getOrigin(headers));
    const { id } = params;

    await db.update(inboxParticipants)
      .set({ lastReadAt: new Date() })
      .where(and(eq(inboxParticipants.conversationId, id), eq(inboxParticipants.userId, user.id)));

    try {
      const { sql } = await import('drizzle-orm');
      await db.execute(sql`
        DELETE FROM notifications 
        WHERE user_id = ${user.id}
        AND category = 'CHAT'
        AND type = 'NEW_MESSAGE'
        AND metadata IS NOT NULL
        AND CAST(metadata AS jsonb)->>'conversationId' = ${id}
      `);
    } catch (err) {
      console.warn('Failed to delete notifications on markRead', err);
    }

    await clearPushGroup(user.id, 'CHAT', id);

    return { success: true };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Every non-admin's search result list is prefixed with this regardless of
// what they typed (or before they've typed anything at all) - "message
// support" needs to always be reachable from chat search, not conditional
// on guessing an admin's name. Picks one admin as the fixed support contact
// (oldest admin account, i.e. whichever admin id sorts first - stable pick,
// not the "most recently added" admin bouncing the destination around).
// There's no dedicated "support admin" flag in the schema; this is the
// simplest stable default without adding one.
async function getSupportAdmin(): Promise<{ id: string; fullName: string } | null> {
  const rows = await db.select({ id: users.id, fullName: users.fullName })
    .from(admins)
    .innerJoin(users, eq(users.id, admins.id))
    .orderBy(admins.id)
    .limit(1);
  return rows[0] || null;
}

export async function searchUsers({ query, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization'], getOrigin(headers));
    const { q } = query;

    const isAdmin = user.roles.includes('ADMIN');
    const supportEntry = isAdmin ? null : await getSupportAdmin();
    const supportResult = supportEntry && supportEntry.id !== user.id
      ? [{ id: supportEntry.id, fullName: 'Message Admin', email: '', isSupport: true }]
      : [];

    if (!q || q.length < 2) {
      return { success: true, users: supportResult };
    }

    // Scope by real DB role membership (user.roles), not user.activeRole - the
    // latter is derived from Origin-header sniffing + a JWT portal claim and
    // silently falls back to undefined→'STUDENT' whenever that heuristic
    // misfires, which made admin's search fall into the STUDENT branch below
    // and filter results down to "my teachers" (empty, since an admin has no
    // batch enrollment) - i.e. admin's new-chat search always came back empty.
    // An admin sees everyone; roles is reliably populated straight from the
    // admins/teachers/students tables regardless of origin detection.
    const isTeacher = !isAdmin && user.roles.includes('TEACHER');
    const isStudentOnly = !isAdmin && !isTeacher && user.roles.includes('STUDENT');

    let baseQuery = db.select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      avatarUrl: users.avatarUrl
    }).from(users);

    const results = await baseQuery
      .where(or(
        ilike(users.fullName, `%${q}%`),
        ilike(users.email, `%${q}%`)
      ))
      .limit(100); // Fetch more so we can filter in memory for simplicity

    let finalResults = results.filter(u => u.id !== user.id && u.id !== supportEntry?.id);

    if (isTeacher) {
      const authRows = await db.execute(sql`
        SELECT bs.student_id
        FROM batches b
        JOIN batch_students bs ON b.id = bs.batch_id
        WHERE b.teacher_id = ${user.id}
      `);
      const myStudentIds = new Set(authRows.map((r: any) => r.student_id));
      finalResults = finalResults.filter(u => myStudentIds.has(u.id));
    } else if (isStudentOnly) {
      const authRows = await db.execute(sql`
        SELECT b.teacher_id
        FROM batches b
        JOIN batch_students bs ON b.id = bs.batch_id
        WHERE bs.student_id = ${user.id}
      `);
      const myTeacherIds = new Set(authRows.map((r: any) => r.teacher_id));
      finalResults = finalResults.filter(u => myTeacherIds.has(u.id));
    }
    // isAdmin: no filtering - admin can start a conversation with anyone.

    const signedResults = await signAvatarUrls(finalResults.slice(0, 10));
    return { success: true, users: [...supportResult, ...signedResults] };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}
