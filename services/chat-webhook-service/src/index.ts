import { Elysia, t } from 'elysia';
import { cors } from '@elysiajs/cors';
import { handleLiveKitWebhook } from './webhook';
import { verifyWhatsAppWebhook, handleWhatsAppWebhook } from './whatsapp-webhook';
import { getConversations, createConversation, getMessages, sendMessage, markConversationRead, searchUsers, generateInboxAttachmentUploadUrl } from './chat-controllers';
import { getNotifications, getUnreadCount, markNotificationRead, markAllRead, registerPushToken, unregisterPushToken } from './notification-controllers';
import { getClassroomChatHistory, getWhiteboardHistory, getWhiteboardSessions, getRecordingReplay, getWhiteboardReplayWindow, getCurrentPoll, getPollResult, generateChatAttachmentUploadUrl, reportClientDiagnostics, getClassDiagnostics, getWhiteboardImageUploadUrl, signWhiteboardImagePaths } from './classroom-controllers';
import { networkTestDownload, networkTestUpload } from './network-test-controllers';
import { notificationsStream, inboxStream, classroomStream } from './ws-controllers';
import { startPollReconciliation } from './poll-handler';
import { workerData } from 'worker_threads';

const port = workerData?.port || process.env.PORT || 3003;

if (!process.env.DATABASE_URL) throw new Error('Startup error: DATABASE_URL is missing.');
if (!process.env.SUPABASE_JWT_SECRET) throw new Error('Startup error: SUPABASE_JWT_SECRET is missing.');

const app = new Elysia()
  .use(cors({ origin: true }))
  .onBeforeHandle(({ request }: any) => {
    // console.log(`[Chat Service] Incoming ${request.method} ${new URL(request.url).pathname}`);
  })
  .onError(({ code, error, set }: any) => {
    if (code === 'NOT_FOUND') {
      set.status = 404;
      return { success: false, error: 'Not Found' };
    }
    console.error(`Error (${code}):`, error);
    if (code === 'VALIDATION') {
      set.status = 400;
      return { success: false, error: 'Validation Error', details: error.validator };
    }
    return { success: false, error: error.message };
  })
  .post('/webhooks/livekit', handleLiveKitWebhook)
  .get('/webhooks/whatsapp', verifyWhatsAppWebhook)
  // Raw text: the signature covers the exact bytes Meta sent.
  .post('/webhooks/whatsapp', handleWhatsAppWebhook, { parse: 'text' })
  // Notifications REST
  .get('/notifications', getNotifications)
  .get('/notifications/unread-count', getUnreadCount)
  .put('/notifications/:id/read', markNotificationRead)
  .put('/notifications/read-all', markAllRead)
  .post('/notifications/push-token', registerPushToken)
  .delete('/notifications/push-token', unregisterPushToken)
  // Inbox REST
  .get('/inbox/conversations', getConversations)
  .post('/inbox/conversations', createConversation)
  .get('/inbox/conversations/:id/messages', getMessages)
  .post('/inbox/conversations/:id/messages', sendMessage)
  .post('/inbox/conversations/:id/attachments/upload-url', generateInboxAttachmentUploadUrl, { body: t.Object({ fileName: t.String(), fileType: t.Optional(t.String()) }) })
  .put('/inbox/conversations/:id/read', markConversationRead)
  .get('/inbox/users/search', searchUsers)
  .get('/chat/history/:classId', getClassroomChatHistory)
  .get('/whiteboard/history/:classId', getWhiteboardHistory)
  .get('/whiteboard/sessions/:classId', getWhiteboardSessions)
  .post('/whiteboard/:classId/image-upload-url', getWhiteboardImageUploadUrl)
  .post('/whiteboard/:classId/image-sign', signWhiteboardImagePaths)
  // One-shot consolidated payload for the recording replayer (classInfo, participants,
  // video tracks, all whiteboard events, all chat messages, and computed
  // sessionStart/totalDuration) - under /whiteboard/* so it's already covered by the
  // existing Nginx routing to this service, no gateway config change needed.
  .get('/whiteboard/replay/:classId', getRecordingReplay)
  // Windowed whiteboard fetch for the replay player - see getWhiteboardReplayWindow's
  // own comment for why this exists separately from the one-shot endpoint above.
  .get('/whiteboard/replay/:classId/window', getWhiteboardReplayWindow)
  .get('/polls/current/:classId', getCurrentPoll)
  .get('/polls/:pollId/result', getPollResult)
  .post('/chat/attachments/upload-url/:classId', generateChatAttachmentUploadUrl, { body: t.Object({ fileName: t.String(), fileType: t.Optional(t.String()) }) })
  .post('/classroom/diagnostics', reportClientDiagnostics)
  .get('/classroom/diagnostics/:classId', getClassDiagnostics)
  // Network diagnosis (NetworkDiagnosis.tsx, host/learn): real client-timed
  // download+upload throughput measurement -- under /classroom/* so it's
  // already covered by existing Nginx routing to this service.
  .get('/classroom/network-test/download', networkTestDownload)
  .post('/classroom/network-test/upload', networkTestUpload)
  .ws('/notifications/stream', notificationsStream)
  .ws('/inbox/stream', inboxStream)
  .ws('/classroom/stream', classroomStream)
  .get('/', () => ({ status: 'ok', service: 'chat-webhook-service' }))
  .get('/health', () => ({ status: 'ok', service: 'chat-webhook-service' }));


app.listen({
  port: Number(port),
  hostname: '0.0.0.0'
}, () => {
  console.log(`Chat & Webhook Service is running on http://${app.server?.hostname}:${app.server?.port}`);
});

// Re-arms in-memory poll timers lost on a mid-poll restart and finalizes any
// poll that's already past its deadline - see poll-handler.ts's own comment.
startPollReconciliation();