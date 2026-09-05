import { Expo } from 'expo-server-sdk';
import { db } from './db';
import { pushTokens } from './schema';
import { eq, inArray } from 'drizzle-orm';
import { redis, invalidateCachePattern } from './redis';

const expo = new Expo();

const PENDING_COUNT_TTL_SECONDS = 60 * 60 * 24 * 3;

/**
 * Which unread items should visually collapse into one growing tray
 * notification instead of stacking a new one per event — chat groups by
 * conversation, most other categories group by whatever entity the event is
 * about (class/batch), falling back to the notification `type` so distinct
 * kinds of updates for the same user never collapse into each other.
 */
export function deriveGroupKey(category: string, type: string, metadata?: Record<string, any> | null): string {
  if (metadata) {
    if (category === 'CHAT' && metadata.conversationId) return String(metadata.conversationId);
    if (metadata.classId) return String(metadata.classId);
    if (metadata.batchId) return String(metadata.batchId);
  }
  return type;
}

async function getTokensForUsers(userIds: string[]): Promise<Map<string, string[]>> {
  if (userIds.length === 0) return new Map();
  const rows = await db.select({ userId: pushTokens.userId, token: pushTokens.token })
    .from(pushTokens)
    .where(inArray(pushTokens.userId, userIds));

  const map = new Map<string, string[]>();
  for (const r of rows) {
    const list = map.get(r.userId) ?? [];
    list.push(r.token);
    map.set(r.userId, list);
  }
  return map;
}

async function removeInvalidTokens(tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  await db.delete(pushTokens).where(inArray(pushTokens.token, tokens));
}

// Delay before checking receipts — Expo's own guidance is ~15 minutes after
// send, since DeviceNotRegistered (the uninstall signal) is reported by
// FCM/APNs asynchronously and almost never shows up on the initial ticket.
const RECEIPT_CHECK_DELAY_MS = 15 * 60 * 1000;

/**
 * A ticket with status 'ok' just means Expo accepted the message for
 * delivery, not that the device actually received it — an uninstalled app's
 * token reliably comes back 'ok' here and only reports DeviceNotRegistered
 * later, on the receipt. Without this second pass, an uninstalled device's
 * push_tokens row only ever got pruned by accident (next time the initial
 * ticket itself happened to error, which doesn't happen for a clean
 * uninstall). Scheduled fire-and-forget; a service restart within the delay
 * window drops the pending check, which just means that token gets pruned
 * on its next send attempt instead — same best-effort tolerance as the rest
 * of this file.
 */
function scheduleReceiptCheck(receiptIdToToken: Map<string, string>): void {
  if (receiptIdToToken.size === 0) return;
  setTimeout(async () => {
    try {
      const receiptIds = Array.from(receiptIdToToken.keys());
      const invalidTokens: string[] = [];
      for (const chunk of expo.chunkPushNotificationReceiptIds(receiptIds)) {
        try {
          const receipts = await expo.getPushNotificationReceiptsAsync(chunk);
          for (const [receiptId, receipt] of Object.entries(receipts) as [string, any][]) {
            if (receipt.status === 'error' && receipt.details?.error === 'DeviceNotRegistered') {
              const token = receiptIdToToken.get(receiptId);
              if (token) invalidTokens.push(token);
            }
          }
        } catch (err: any) {
          console.error('[PushService] Failed to fetch push receipt chunk:', err.message);
        }
      }
      await removeInvalidTokens(invalidTokens);
    } catch (err: any) {
      console.error('[PushService] Receipt check failed:', err.message);
    }
  }, RECEIPT_CHECK_DELAY_MS).unref?.();
}

/**
 * Sends one Expo push per recipient device. A pending-count per (user,
 * category, groupKey) lives in Redis and increments on every call for that
 * group — once it's above 1 the body is prefixed with the running count
 * ("(3) ...") so rapid-fire events (several chat messages before the user
 * opens the thread) read as one accumulating notification rather than N
 * separate identical-looking pushes. Cleared via clearPushGroup/
 * clearAllPushGroups whenever the caller knows the user has read it.
 */
export async function sendGroupedPush(
  recipients: { userId: string; title: string; body: string }[],
  group: { category: string; groupKey: string },
  data?: Record<string, any>,
): Promise<void> {
  if (recipients.length === 0) return;
  try {
    const tokenMap = await getTokensForUsers(recipients.map(r => r.userId));
    if (tokenMap.size === 0) return;

    const messages: any[] = [];
    for (const r of recipients) {
      const tokens = tokenMap.get(r.userId);
      if (!tokens || tokens.length === 0) continue;

      const countKey = `push:pending:${r.userId}:${group.category}:${group.groupKey}`;
      const count = await redis.incr(countKey);
      await redis.expire(countKey, PENDING_COUNT_TTL_SECONDS);
      const body = count > 1 ? `(${count}) ${r.body}` : r.body;

      for (const token of tokens) {
        if (!Expo.isExpoPushToken(token)) continue;
        messages.push({
          to: token,
          title: r.title,
          body,
          data: { ...data, category: group.category, groupKey: group.groupKey },
          // Android requires `channelId` to match a channel already created
          // ON THE DEVICE (Notifications.setNotificationChannelAsync) — one
          // that doesn't exist gets the notification silently dropped, no
          // error surfaced back to us. The client only ever creates a single
          // static 'default' channel (see registerForPushNotifications.ts) —
          // this used to mint a brand-new per-(category,groupKey) channel id
          // per message (e.g. a distinct one per chat conversation), which
          // never matched anything the device had created, so essentially
          // every Android push (chat most of all, since groupKey is the
          // conversationId there) was silently swallowed. Grouping/collapsing
          // rapid-fire notifications is already handled by the running count
          // prefixed onto `body` above — it never needed a distinct channel.
          channelId: 'default',
          priority: 'high',
        });
      }
    }

    if (messages.length === 0) return;

    const chunks = expo.chunkPushNotifications(messages);
    const invalidTokens: string[] = [];
    const receiptIdToToken = new Map<string, string>();
    for (const chunk of chunks) {
      try {
        const tickets = await expo.sendPushNotificationsAsync(chunk);
        tickets.forEach((ticket: any, i: number) => {
          if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
            invalidTokens.push(chunk[i].to as string);
          } else if (ticket.status === 'ok' && ticket.id) {
            receiptIdToToken.set(ticket.id, chunk[i].to as string);
          }
        });
      } catch (err: any) {
        console.error('[PushService] Failed to send push chunk:', err.message);
      }
    }
    await removeInvalidTokens(invalidTokens);
    scheduleReceiptCheck(receiptIdToToken);
  } catch (err: any) {
    console.error('[PushService] sendGroupedPush failed:', err.message);
  }
}

/** Resets one group's pending count — call when the user reads that specific thing. */
export async function clearPushGroup(userId: string, category: string, groupKey: string): Promise<void> {
  await redis.del(`push:pending:${userId}:${category}:${groupKey}`);
}

/** Resets every group's pending count for a user — call on "mark all read". */
export async function clearAllPushGroups(userId: string): Promise<void> {
  await invalidateCachePattern(`push:pending:${userId}:*`);
}
