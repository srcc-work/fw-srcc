import { db } from '../../shared/db';
import { notifications, pushTokens } from '../../shared/schema';
import { eq, desc, and } from 'drizzle-orm';
import { verifyToken } from '../../shared/authMiddleware';
import { deriveGroupKey, clearPushGroup, clearAllPushGroups } from '../../shared/pushService';

export async function getNotifications({ query, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const limit = query?.limit ? parseInt(query.limit) : 20;

    const results = await db.select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);

    return { success: true, notifications: results };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function getUnreadCount({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    const countQuery = await db.select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), eq(notifications.read, false)));

    return { success: true, unreadCount: countQuery.length };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function markNotificationRead({ params, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { id } = params;

    const updated = await db.update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
      .returning({ id: notifications.id, category: notifications.category, type: notifications.type, metadata: notifications.metadata });

    if (updated.length === 0) {
      set.status = 404; return { success: false, error: 'Notification not found.' };
    }

    const row = updated[0];
    let metadata: Record<string, any> | null = null;
    try { metadata = row.metadata ? JSON.parse(row.metadata) : null; } catch {}
    await clearPushGroup(user.id, row.category, deriveGroupKey(row.category, row.type, metadata));

    return { success: true };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function markAllRead({ headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);

    await db.update(notifications)
      .set({ read: true })
      .where(eq(notifications.userId, user.id));

    await clearAllPushGroups(user.id);

    return { success: true };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

export async function registerPushToken({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { token, platform } = body ?? {};
    if (!token) { set.status = 400; return { success: false, error: 'token is required' }; }

    await db.insert(pushTokens)
      .values({ userId: user.id, token, platform: platform ?? null })
      .onConflictDoUpdate({
        target: pushTokens.token,
        set: { userId: user.id, platform: platform ?? null, updatedAt: new Date() },
      });

    return { success: true };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}

// Called on sign-out so a device stops receiving push after logout instead of
// riding the stale row until Expo/FCM eventually reports it DeviceNotRegistered
// (which only happens after uninstall, never after a plain logout).
export async function unregisterPushToken({ body, headers, set }: any) {
  try {
    const user = await verifyToken(headers['authorization']);
    const { token } = body ?? {};
    if (!token) { set.status = 400; return { success: false, error: 'token is required' }; }

    await db.delete(pushTokens)
      .where(and(eq(pushTokens.token, token), eq(pushTokens.userId, user.id)));

    return { success: true };
  } catch (err: any) {
    set.status = 401; return { success: false, error: err.message };
  }
}
