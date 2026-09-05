import { Elysia } from 'elysia';
import { cors } from '@elysiajs/cors';
import { approveSchedule, teacherJoinRoom, studentJoinRoom, createClass, getClasses, getStudentClasses, endClass, getTeacherStudents, getTeacherEarnings, getTeacherDashboardData, getTeachers, getTeacherRecordings, updateTimetableAgenda, getClassParticipants, deleteClass, deleteClassRecording, getClassAttendance, getStudentAttendanceSummary, getStudentAttendanceList, getTeacherAttendanceList, getStudentDetailForTeacher, muteClassParticipant, kickClassParticipant, restrictStudentFromCourse, overrideCourseRestriction, getCourseRestrictions, adminObserveRoom, terminateClass } from './controllers';
import { getStudentPreferences, upsertStudentPreferences, addStudentSubjectSlot, updateStudentSubjectSlot, deleteStudentSubjectSlot, getTeacherBatches, getStudentBatches, getStudentRequests, rejectStudentRequest, getStudentsDirectory, getTeachersDirectory, getBatchFormData, getTeacherDetailAdmin, updateTeacherAdmin, getStudentDetailAdmin, updateStudentAdmin, getTeacherDetailForStudent, createManualBatch, getAllBatches, deleteBatchesAdmin, restoreBatchesAdmin, permanentlyDeleteBatchesAdmin, getBatchesStats, raiseStudentRequest, getMyStudentRequests, getTrialStatus, getCourseSelectionData, createCheckoutSession, verifyCheckoutPayment, getStudentPaymentHistory, previewPromoCode, approveBatch, rejectBatch, editBatch, getAdminSchedule, getBatchTimetableAdmin, updateClassAdmin, createBatchChangeRequest, getMyBatchChangeRequests, getBatchChangeRequestsAdmin, reviewBatchChangeRequest, getPromoCodesAdmin, createPromoCodeAdmin, updatePromoCodeAdmin, deletePromoCodeAdmin } from './preferenceControllers';
import { getStudentPayments, payForBatch, getAdminPayments, remindPayment, getAdminPaymentRazorpayDetails } from './paymentControllers';
import { getOptions, getAllOptions, createOption, updateOption, deleteOption } from './optionsControllers';
import { getSiteContent, createSiteContentItem, updateSiteContentItem, deleteSiteContentItem, updateSiteSettingsAdmin, generateSiteContentImageUploadUrl } from './siteContentControllers';
import { getBundles, upsertBundle, deleteBundle, getSubjectAvailabilityMatrix, seedDefaultSubjectBundles } from './bundleControllers';
import { getRecommendationSettingsAdmin, updateRecommendationSettingsAdmin } from './recommendationSettingsControllers';
import { createSupportTicket, getMySupportTickets, getSupportTicketDetail, addSupportTicketMessage, getSupportTicketsAdmin, getSupportTicketsCountAdmin, updateSupportTicketAdmin } from './supportTicketControllers';
import { generateNoteUploadUrl, createClassNote, getClassNotes, deleteClassNote, viewClassNote } from './notesControllers';
import { generateHomeworkUploadUrl, createHomework, deleteHomework, getClassHomework, generateHomeworkSubmissionUploadUrl, submitHomework, getHomeworkInsights } from './homeworkControllers';
import { getAdminDashboardStats } from './adminDashboardController';
import { getParentChildren, getParentChildSchedule, getParentChildDashboard, getParentChildAttendance, parentJoinRoom } from './parentControllers';
import { getTeacherPayoutDetails, setTeacherPayoutDetails, getTeacherPaymentEligibility, requestTeacherPayment, getMyTeacherPayments, getTeacherPaymentDetail, getTeacherPaymentInvoice, getAdminTeacherPayments, getAdminTeacherPaymentReport, getAdminPaymentPayoutDetails, generateTeacherPaymentProofUploadUrl, updateAdminTeacherPayment, rejectAdminTeacherPayment, payAdminTeacherPayment, setBatchTeacherPaymentRate } from './teacherPaymentControllers';
import { getRenewalEligibility, createRenewalCheckout, verifyRenewalPayment } from './renewalControllers';
import { getBatchPurchaseDetails } from './batchPurchaseDetailsControllers';
import { workerData } from 'worker_threads';
import { db } from '../../shared/db';
import { classes, classEnrollments, admins, batchStudents } from '../../shared/schema';
import { sql, and, eq, lte, gte } from 'drizzle-orm';

console.log("Applying emergency schema migrations...");
db.execute(sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS is_evaluation boolean DEFAULT false NOT NULL`)
  .then(() => console.log("Emergency migration complete"))
  .catch(e => console.error("Emergency migration failed/already-applied:", e));

import { createBulkNotifications } from '../../shared/notificationHelper';
import { startNotificationJobs, startAttendanceFinalizer } from './cron/notificationJobs';
import { startRecordingCleanupJob } from './cron/recordingCleanupJob';
import { startDiagnosticsCleanupJob } from './cron/diagnosticsCleanupJob';
import { startHealthCheckJob } from './cron/healthCheckJob';
import { startTeacherPaymentReminderJob } from './cron/teacherPaymentReminderJob';
import { getPlatformStatus, getPlatformSettingsAdmin, updatePlatformSettingsAdmin, getServiceHealthAdmin, getPrelaunchSignupsAdmin, joinPrelaunchWaitlist, notifyPrelaunchSignupsAdmin, notifyOnePrelaunchSignupAdmin } from './platformControllers';
import { getBroadcastRecipients, sendBroadcast, listBroadcasts } from './broadcastControllers';
import { createMaintenanceGuard } from '../../shared/maintenanceGuard';

const port = workerData?.port || process.env.PORT || 3002;

if (!process.env.DATABASE_URL) throw new Error('Startup error: DATABASE_URL is missing.');
if (!process.env.SUPABASE_JWT_SECRET) throw new Error('Startup error: SUPABASE_JWT_SECRET is missing.');
if (!process.env.LIVEKIT_API_KEY) throw new Error('Startup error: LIVEKIT_API_KEY is missing.');
if (!process.env.LIVEKIT_API_SECRET) throw new Error('Startup error: LIVEKIT_API_SECRET is missing.');
if (!process.env.LIVEKIT_URL) throw new Error('Startup error: LIVEKIT_URL is missing.');

const app = new Elysia()
  .use(cors())
  .onStart(() => {
    // startNotificationJobs(); // still disabled — see notificationJobs.ts comment
    startAttendanceFinalizer();
    startRecordingCleanupJob();
    startDiagnosticsCleanupJob();
    startHealthCheckJob();
    startTeacherPaymentReminderJob();
  })
  .onBeforeHandle(({ request }: any) => {
    const url = new URL(request.url);
    console.log(`[Scheduling Service] ${request.method} ${url.pathname}`);
  })
  .onBeforeHandle(createMaintenanceGuard(['/health', '/platform/status', '/platform/waitlist/join', '/admin/']))
  .onError(({ code, error, set, request }: any) => {
    if (code === 'NOT_FOUND') {
      set.status = 404;
      const url = new URL(request.url);
      return { 
        success: false, 
        error: 'Not Found', 
        path: url.pathname,
        method: request.method,
        service: 'scheduling-service'
      };
    }
    console.error(`Error (${code}):`, error);
    if (code === 'VALIDATION') {
      set.status = 400;
      return { success: false, error: 'Validation Error', details: error.validator };
    }
    return { success: false, error: error.message };
  })
  .post('/admin/schedules/:id/approve', approveSchedule)
  .get('/options/all', getAllOptions)
  .get('/options/:type', getOptions)
  .post('/admin/options/:type', createOption)
  .patch('/admin/options/:type/:id', updateOption)
  .delete('/admin/options/:type/:id', deleteOption)
  .get('/site-content', getSiteContent)
  .post('/admin/site-content/upload-image-url', generateSiteContentImageUploadUrl)
  .patch('/admin/site-content/settings', updateSiteSettingsAdmin)
  .post('/admin/site-content/:type', createSiteContentItem)
  .patch('/admin/site-content/:type/:id', updateSiteContentItem)
  .delete('/admin/site-content/:type/:id', deleteSiteContentItem)
  .get('/admin/bundles', getBundles)
  .get('/admin/bundles/availability-matrix', getSubjectAvailabilityMatrix)
  .post('/admin/bundles/seed-defaults', seedDefaultSubjectBundles)
  .get('/admin/recommendation-settings', getRecommendationSettingsAdmin)
  .patch('/admin/recommendation-settings', updateRecommendationSettingsAdmin)
  .get('/platform/status', getPlatformStatus)
  .post('/platform/waitlist/join', joinPrelaunchWaitlist)
  .get('/admin/platform-settings', getPlatformSettingsAdmin)
  .patch('/admin/platform-settings', updatePlatformSettingsAdmin)
  .get('/admin/platform-health', getServiceHealthAdmin)
  .get('/admin/prelaunch-signups', getPrelaunchSignupsAdmin)
  .post('/admin/prelaunch-signups/notify', notifyPrelaunchSignupsAdmin)
  .post('/admin/prelaunch-signups/:id/notify', notifyOnePrelaunchSignupAdmin)
  .get('/admin/broadcasts/recipients', getBroadcastRecipients)
  .post('/admin/broadcasts/send', sendBroadcast)
  .get('/admin/broadcasts', listBroadcasts)
  .post('/support/tickets', createSupportTicket)
  .get('/support/tickets', getMySupportTickets)
  .get('/support/tickets/:id', getSupportTicketDetail)
  .post('/support/tickets/:id/messages', addSupportTicketMessage)
  .get('/admin/support-tickets', getSupportTicketsAdmin)
  .get('/admin/support-tickets/count', getSupportTicketsCountAdmin)
  .patch('/admin/support-tickets/:id', updateSupportTicketAdmin)
  .post('/admin/bundles', upsertBundle)
  .post('/admin/bundles/:id', upsertBundle)
  .delete('/admin/bundles/:id', deleteBundle)
  .get('/student/payments', getStudentPayments)
  .post('/student/payments/:id/pay', payForBatch)
  .get('/admin/payments', getAdminPayments)
  .get('/admin/payments/:id/razorpay-details', getAdminPaymentRazorpayDetails)
  .post('/admin/payments/:id/remind', remindPayment)
  .get('/teacher/classes', getClasses)
  .post('/teacher/classes/:classId/notes/upload-url', generateNoteUploadUrl)
  .post('/teacher/classes/:classId/notes', createClassNote)
  .get('/classes/:classId/notes', getClassNotes)
  .get('/classes/:classId/notes/:noteId/view', viewClassNote)
  .delete('/teacher/classes/:classId/notes/:noteId', deleteClassNote)
  .post('/teacher/classes/:classId/homework/upload-url', generateHomeworkUploadUrl)
  .post('/teacher/classes/:classId/homework', createHomework)
  .delete('/teacher/homework/:homeworkId', deleteHomework)
  .get('/classes/:classId/homework', getClassHomework)
  .post('/student/homework/:homeworkId/upload-url', generateHomeworkSubmissionUploadUrl)
  .post('/student/homework/:homeworkId/submit', submitHomework)
  .get('/parent/homework-insights/:studentId', getHomeworkInsights)
  .get('/teacher/recordings', getTeacherRecordings)
  .delete('/admin/recordings/:classId', deleteClassRecording)
  .put('/teacher/timetables/:timetableId/agenda', updateTimetableAgenda)
  .post('/teacher/classes/create', createClass)
  .post('/teacher/classes/:classId/end', endClass)
  .post('/teacher/rooms/:classId/join', teacherJoinRoom)
  .post('/student/rooms/:classId/join', studentJoinRoom)
  .get('/teacher/students', getTeacherStudents)
  .get('/teacher/earnings', getTeacherEarnings)
  .get('/teacher/payout-details', getTeacherPayoutDetails)
  .post('/teacher/payout-details', setTeacherPayoutDetails)
  .get('/teacher/payments/eligibility', getTeacherPaymentEligibility)
  .post('/teacher/payments/:batchId/request', requestTeacherPayment)
  .get('/teacher/payments', getMyTeacherPayments)
  .get('/teacher/payments/:paymentId', getTeacherPaymentDetail)
  .get('/teacher/payments/:paymentId/invoice', getTeacherPaymentInvoice)
  .get('/admin/teacher-payments', getAdminTeacherPayments)
  .get('/admin/teacher-payments/:paymentId/report', getAdminTeacherPaymentReport)
  .get('/admin/teacher-payments/:paymentId/payout-details', getAdminPaymentPayoutDetails)
  .post('/admin/teacher-payments/proof/upload-url', generateTeacherPaymentProofUploadUrl)
  .patch('/admin/teacher-payments/:paymentId', updateAdminTeacherPayment)
  .post('/admin/teacher-payments/:paymentId/reject', rejectAdminTeacherPayment)
  .post('/admin/teacher-payments/:paymentId/pay', payAdminTeacherPayment)
  .patch('/admin/batches/:id/teacher-payment-rate', setBatchTeacherPaymentRate)
  .get('/teacher/dashboard-data', getTeacherDashboardData)
  .get('/student/classes', getStudentClasses)
  // --- Removed: Course CRUD routes (obsolete) ---
  // .get('/courses', ...) .post('/courses', ...) etc. have been removed.
  .get('/users/teachers', getTeachers)
  .get('/classes/:classId/participants', getClassParticipants)
  .get('/classes/:classId/attendance', getClassAttendance)
  .get('/student/attendance-summary', getStudentAttendanceSummary)
  .get('/student/attendance-list', getStudentAttendanceList)
  .get('/teacher/attendance', getTeacherAttendanceList)
  .get('/teacher/students/:studentId', getStudentDetailForTeacher)
  .get('/student/teachers/:teacherId', getTeacherDetailForStudent)
  .delete('/teacher/classes/:classId', deleteClass)
  .post('/teacher/classes/:classId/participants/:userId/mute', muteClassParticipant)
  .post('/teacher/classes/:classId/participants/:userId/kick', kickClassParticipant)
  .post('/teacher/batches/:batchId/students/:studentId/restrict', restrictStudentFromCourse)
  .get('/admin/restrictions', getCourseRestrictions)
  .patch('/admin/restrictions/:id/override', overrideCourseRestriction)
  .post('/admin/classes/:classId/observe', adminObserveRoom)
  .post('/admin/classes/:classId/terminate', terminateClass)
  // --- Preference-Based Enrollment Routes ---
  .get('/student/preferences', getStudentPreferences)
  .post('/student/preferences', upsertStudentPreferences)
  .post('/student/requests', raiseStudentRequest)
  .get('/student/requests', getMyStudentRequests)
  .get('/student/trial-status', getTrialStatus)
  .get('/student/course-selection/data', getCourseSelectionData)
  .post('/student/course-selection/checkout', createCheckoutSession)
  .post('/student/course-selection/verify-payment', verifyCheckoutPayment)
  .post('/student/course-selection/preview-promo', previewPromoCode)
  .get('/student/payments/history', getStudentPaymentHistory)
  .get('/admin/promo-codes', getPromoCodesAdmin)
  .post('/admin/promo-codes', createPromoCodeAdmin)
  .patch('/admin/promo-codes/:id', updatePromoCodeAdmin)
  .delete('/admin/promo-codes/:id', deletePromoCodeAdmin)
  .post('/student/subject-slots', addStudentSubjectSlot)
  .put('/student/subject-slots/:id', updateStudentSubjectSlot)
  .delete('/student/subject-slots/:id', deleteStudentSubjectSlot)
  .get('/teacher/batches', getTeacherBatches)
  .get('/student/batches', getStudentBatches)
  .get('/student/batches/:id/renewal-eligibility', getRenewalEligibility)
  .post('/student/batches/:id/renew-checkout', createRenewalCheckout)
  .post('/student/batches/verify-renewal-payment', verifyRenewalPayment)
  .get('/admin/batches/:id/purchase-details', getBatchPurchaseDetails)
  .post('/student/batch-change-requests', createBatchChangeRequest)
  .get('/student/batch-change-requests', getMyBatchChangeRequests)
  .get('/admin/batch-change-requests', getBatchChangeRequestsAdmin)
  .patch('/admin/batch-change-requests/:id', reviewBatchChangeRequest)
  .get('/admin/student-requests', getStudentRequests)
  .patch('/admin/student-requests/:id/reject', rejectStudentRequest)
  .get('/admin/students-directory', getStudentsDirectory)
  .get('/admin/teachers-directory', getTeachersDirectory)
  .get('/admin/batch-form-data', getBatchFormData)
  .get('/admin/teachers/:id', getTeacherDetailAdmin)
  .patch('/admin/teachers/:id', updateTeacherAdmin)
  .get('/admin/students/:id', getStudentDetailAdmin)
  .patch('/admin/students/:id', updateStudentAdmin)
  .post('/admin/batches/create-manual', createManualBatch)
  .get('/admin/batches', getAllBatches)
  .delete('/admin/batches', deleteBatchesAdmin)
  .post('/admin/batches/restore', restoreBatchesAdmin)
  .delete('/admin/batches/permanent', permanentlyDeleteBatchesAdmin)
  .get('/admin/batches/stats', getBatchesStats)
  .patch('/admin/batches/:id/approve', approveBatch)
  .patch('/admin/batches/:id/reject', rejectBatch)
  .patch('/admin/batches/:id', editBatch)
  .get('/admin/batches/:id/timetable', getBatchTimetableAdmin)
  .patch('/admin/classes/:classId', updateClassAdmin)
  .get('/admin/schedule', getAdminSchedule)
  .get('/parent/children', getParentChildren)
  .get('/parent/children/:childId/schedule', getParentChildSchedule)
  .get('/parent/children/:childId/dashboard', getParentChildDashboard)
  .get('/parent/children/:childId/attendance', getParentChildAttendance)
  .post('/parent/children/:childId/classroom/rooms/:classId/join', parentJoinRoom)
  .get('/admin/dashboard-stats', getAdminDashboardStats)
  .get('/', () => ({ status: 'ok', service: 'scheduling-service' }))
  .get('/health', () => ({ status: 'ok', service: 'scheduling-service' }));

app.listen({
  port: Number(port),
  hostname: '0.0.0.0'
}, () => {
  console.log(`Scheduling & Session Host Service is running on http://${app.server?.hostname}:${app.server?.port}`);
});

// --- Automated Notification Intervals ---

// 1. Upcoming Class Checker (Runs every 5 mins)
setInterval(async () => {
  try {
    const now = new Date();
    const fifteenMinsFromNow = new Date(now.getTime() + 15 * 60000);
    
    // Find ACTIVE/APPROVED classes starting in next 15 mins
    const upcomingClasses = await db.select().from(classes)
      .where(and(
        lte(classes.scheduledFor, fifteenMinsFromNow),
        gte(classes.scheduledFor, now),
        eq(classes.status, 'APPROVED') // Using APPROVED for upcoming
      ));

    for (const c of upcomingClasses) {
      const enrollments = await db.select().from(classEnrollments).where(eq(classEnrollments.classId, c.id));
      const studentIds = enrollments.map(e => e.studentId);
      if (studentIds.length > 0) {
        await createBulkNotifications(studentIds, {
          category: 'SCHEDULE',
          type: 'UPCOMING_CLASS',
          title: 'Class Starting Soon',
          message: `Your class "${c.title}" is starting in less than 15 minutes.`,
          metadata: { classId: c.id }
        });
        // Mark class as ACTIVE to prevent duplicate notifications
        await db.update(classes).set({ status: 'ACTIVE' }).where(eq(classes.id, c.id));
      }
    }
  } catch (err) {
    console.error('[Cron] Error checking upcoming classes:', err);
  }
}, 5 * 60 * 1000);

// 2. Class Halfway Checker (Runs every 5 mins)
setInterval(async () => {
  try {
    const nowMs = Date.now();
    // Find ACTIVE classes where recording started, and time elapsed > duration/2
    const activeClasses = await db.select().from(classes).where(eq(classes.status, 'ACTIVE'));
    
    for (const c of activeClasses) {
      if (c.recordingStartedAt && c.duration) {
        const halfwayMs = c.recordingStartedAt + ((c.duration * 60 * 1000) / 2);
        if (nowMs > halfwayMs) {
          const { getCache, setCache } = await import('../../shared/redis');
          const notifKey = `notified:class_halfway:${c.id}`;
          const alreadyNotified = await getCache(notifKey);
          
          if (!alreadyNotified) {
            const enrollments = await db.select().from(classEnrollments).where(eq(classEnrollments.classId, c.id));
            const studentIds = enrollments.map(e => e.studentId);
            if (studentIds.length > 0) {
              await createBulkNotifications(studentIds, {
                category: 'SCHEDULE',
                type: 'CLASS_HALFWAY',
                title: 'Class is Halfway Done',
                message: `The class "${c.title}" is already halfway through. Join now!`,
                metadata: { classId: c.id }
              });
            }
            await setCache(notifKey, 'true', 0); // Permanent flag
          }
        }
      }
    }
  } catch (err) {
    console.error('[Cron] Error checking halfway classes:', err);
  }
}, 5 * 60 * 1000);

// 3. Teacher No-Show Checker (Runs every 5 mins) — alerts admins when a class's
// scheduled start has passed by more than 10 minutes and nobody has published
// any track yet. `recordingStartedAt` is only ever set the moment someone's
// mic/cam/screen actually goes live in the room, so a still-null value at this
// point means the class is ACTIVE (that flag flips 15 min before start,
// regardless of attendance — see checker #1) but nobody is actually running
// it. This is a "someone joined" proxy, not "the teacher specifically joined"
// — Phase 7's per-participant attendance table will make this precise; good
// enough heuristic until then.
setInterval(async () => {
  try {
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
    const overdueClasses = await db.select().from(classes)
      .where(and(eq(classes.status, 'ACTIVE'), lte(classes.scheduledFor, tenMinAgo)));

    for (const c of overdueClasses) {
      if (c.recordingStartedAt) continue;

      const { getCache, setCache } = await import('../../shared/redis');
      const notifKey = `notified:teacher_no_show:${c.id}`;
      const alreadyNotified = await getCache(notifKey);
      if (alreadyNotified) continue;

      const adminRows = await db.select({ id: admins.id }).from(admins);
      const adminIds = adminRows.map(a => a.id);
      if (adminIds.length > 0) {
        await createBulkNotifications(adminIds, {
          category: 'SYSTEM',
          type: 'TEACHER_NO_SHOW',
          title: 'Teacher has not joined class',
          message: `"${c.title}" was scheduled to start over 10 minutes ago and the teacher (${c.teacherName || c.teacherId}) has not joined yet.`,
          metadata: { classId: c.id, teacherId: c.teacherId },
          email: true,
        });
      }
      await setCache(notifKey, 'true', 0); // Permanent flag — one alert per class
    }
  } catch (err) {
    console.error('[Cron] Error checking teacher no-shows:', err);
  }
}, 5 * 60 * 1000);
// Reload
