import { Elysia } from 'elysia';
import { cors } from '@elysiajs/cors';
import { announceWrites } from '../../shared/liveSync';
import { approveSchedule, teacherJoinRoom, studentJoinRoom, createClass, getClasses, getStudentClasses, endClass, getTeacherStudents, getTeacherEarnings, getTeacherDashboardData, getTeachers, getTeacherRecordings, updateTimetableAgenda, getClassParticipants, deleteClass, deleteClassRecording, getClassAttendance, getStudentAttendanceSummary, getStudentAttendanceList, getTeacherAttendanceList, getStudentDetailForTeacher, muteClassParticipant, kickClassParticipant, restrictStudentFromCourse, overrideCourseRestriction, getCourseRestrictions, adminObserveRoom, terminateClass } from './controllers';
import { getTeacherBatches, getStudentBatches, getStudentsDirectory, getTeachersDirectory, getBatchFormData, getTeacherDetailAdmin, updateTeacherAdmin, getStudentDetailAdmin, updateStudentAdmin, getTeacherDetailForStudent, createManualBatch, getAllBatches, deleteBatchesAdmin, restoreBatchesAdmin, permanentlyDeleteBatchesAdmin, getBatchesStats, getStudentPaymentHistory, editBatch, getAdminSchedule, getBatchTimetableAdmin, updateClassAdmin, getPromoCodesAdmin, createPromoCodeAdmin, updatePromoCodeAdmin, deletePromoCodeAdmin } from './preferenceControllers';
import { getStudentPayments, payForBatch, getAdminPayments, remindPayment, getAdminPaymentRazorpayDetails, getStudentPaymentRazorpayDetails } from './paymentControllers';
import { listFeePlansAdmin, createAdHocFeeAdmin, updateFeePlanAdmin, cancelFeePlanAdmin, grantOverrideAdmin, getMyFeePlansStudent, chooseFeePlanTypeStudent } from './feePlanControllers';
import { createInstallmentOrderStudent, verifyInstallmentPaymentStudent, createPayoffOrderStudent, verifyPayoffStudent } from './feePaymentControllers';
import { getOptions, getAllOptions, createOption, updateOption, deleteOption } from './optionsControllers';
import { getSiteContent, getSiteContentAdmin, getBlogPostsPublic, getBlogPostPublic, getCataloguePublic, createSiteContentItem, updateSiteContentItem, deleteSiteContentItem, updateSiteSettingsAdmin, generateSiteContentImageUploadUrl, submitContactForm, requestCallback, listContactSubmissionsAdmin, markContactSubmissionReadAdmin } from './siteContentControllers';
import { generateNoteUploadUrl, createClassNote, getClassNotes, deleteClassNote, viewClassNote, getBatchResources } from './notesControllers';
import { generateHomeworkUploadUrl, createHomework, deleteHomework, getClassHomework, generateHomeworkSubmissionUploadUrl, submitHomework, getStudentAllHomework, getTeacherAllHomework, getHomeworkSubmissions, gradeHomeworkSubmission } from './homeworkControllers';
import { getStudentFeedbackQueue, submitClassFeedback, getAdminTeacherRatings } from './feedbackControllers';
import { getAdminReferrals, updateReferralStatusAdmin } from './referralControllers';
import { getMyReferrals, createMyReferral, getReferralSettings, updateReferralSettings, releaseReferralReward } from './referralRewards';
import { getStudentAdmission, updateStudentAdmission, getMyAdmission, getIdCards } from './admission';
import { listFeeCreditsAdmin, createFeeDeductionAdmin, deleteFeeDeductionAdmin, collectInstallmentAdmin, listReceiptsAdmin, getMyFeeRecords } from './feeCredits';
import { listLeads, createLead, updateLead, moveLead, deleteLead, listLeadNotes, addLeadNote } from './leadControllers';
import { listExpenses, createExpense, updateExpense, deleteExpense, getIncomeStatement, listStaff, createStaff, updateStaff, deleteStaff } from './financeControllers';
import { listNotices, createNotice, updateNotice, deleteNotice, listCalendarEvents, createCalendarEvent, updateCalendarEvent, deleteCalendarEvent, listTasks, createTask, updateTask, setTaskStatus, deleteTask } from './workspaceControllers';
import { listIdeas, createIdea, updateIdea, deleteIdea, voteIdea, getIntegrations, getGettingStarted } from './productControllers';
import { getMyLeaves, requestLeave, cancelMyLeave, listLeavesAdmin, reviewLeaveAdmin, getSubstituteOptions, adjustClassAdmin, cancelClassAdmin, listClassAdjustments } from './leaveControllers';
import { getMyPlans, createPlan, copyPlans, updatePlan, deletePlan, listPlansAdmin, getSessionsPublic, listSessionsAdmin, saveSessionAdmin, deleteSessionAdmin, assignBatchesToSession, copySessionAdmin } from './plannerControllers';
import { getStudyRoomAdmin, createSeats, updateSeat, deleteSeat, saveSlot, deleteSlot, createBooking, payBooking, cancelBooking, getMyStudyBookings, getStudySeatOptions, requestStudySeat, withdrawStudyRequest, approveStudyRequest, declineStudyRequest } from './studyRoomControllers';
import { getMyCertificates, getAdminCertificates, issueCertificateAdmin, createCertificateRuleAdmin, deleteCertificateRuleAdmin, verifyCertificatePublic } from './certificateControllers';
import { getDocumentTemplatesAdmin, generateTemplateBackgroundUploadUrl, createDocumentTemplateAdmin, updateDocumentTemplateAdmin, deleteDocumentTemplateAdmin } from './documentTemplateControllers';
import { getLibraryCatalog, getStudentBookIssues, generateLibraryCoverUploadUrl, createLibraryBookAdmin, updateLibraryBookAdmin, deleteLibraryBookAdmin, getAdminCirculation, issueBookAdmin, returnBookAdmin, requestBookIssue, getStudentBookRequests, getAdminBookRequests, approveBookRequestAdmin, rejectBookRequestAdmin } from './libraryControllers';
import { getStudentBatchChangeOptions, generateBatchChangeUploadUrl, createBatchChangeRequest, getStudentBatchChangeRequests, getAdminBatchChangeRequests, decideBatchChangeRequestAdmin } from './batchChangeControllers';
import { createCourse, updateCourse, deleteCourse, submitCourseForReview, createModule, deleteModule, generateEpisodeUploadUrl, createEpisode, deleteEpisode, getCourseDetail, getTeacherCourses, getTeacherBatchOptionsForCourses, getStudentCourses, getAdminCourseReviewQueue, reviewCourseAdmin } from './courseControllers';
import { getAdminDashboardStats, getTeacherAttention } from './adminDashboardController';
import { editMyDoubt, withdrawMyDoubt, withdrawMyReferral, withdrawMyBookRequest, withdrawMyBatchChange, updateHomework, updateCertificateRule, revokeCertificate } from './selfServiceControllers';
import { getTeacherPayoutDetails, setTeacherPayoutDetails, getMyTeacherPayments, getTeacherPaymentDetail, getTeacherPaymentInvoice, getAdminTeacherPayments, getAdminTeacherPaymentReport, getAdminPaymentPayoutDetails, generateTeacherPaymentProofUploadUrl, updateAdminTeacherPayment, rejectAdminTeacherPayment, payAdminTeacherPayment, setBatchTeacherPaymentRate } from './teacherPaymentControllers';
import { getPayProfilesAdmin, setPayProfileAdmin, listPayrollRunsAdmin, createPayrollRunAdmin, getPayrollRunAdmin, deletePayrollRunAdmin, recomputePayrollRunAdmin, addPayslipToRunAdmin, finalizePayrollRunAdmin, addPayslipLineAdmin, updatePayslipLineAdmin, deletePayslipLineAdmin, removePayslipAdmin, getPayslipPayoutDetailsAdmin, payPayslipAdmin, getMyPayslips, getMyPayslipDetail, getMyCurrentPayroll } from './payrollControllers';
import { getCohortsAdmin, upsertCohortAdmin, deleteCohortAdmin, seedDefaultCohortsAdmin } from './cohortControllers';
import { getClassRollCall, markRollCall, getAdminRollCallOverview } from './attendanceControllers';
import {
  getBatchTopicsAdmin, createTopicAdmin, updateTopicAdmin, deleteTopicAdmin,
  getClassTopics, toggleClassTopicCovered, getStudentBatchTopics,
} from './topicsControllers';
import { generateDoubtUploadUrl, createDoubt, getStudentDoubts, getDoubtBatchOptions, getTeacherDoubts, updateDoubt, getAdminDoubtsOverview } from './doubtControllers';
import {
  registerPublic, getRegistrationPublic, getCounsellingSessionTypesPublic, bookCounsellingSessionPublic,
  createCounsellingPaymentOrderPublic, verifyCounsellingPaymentPublic, createRegistrationFeeOrderPublic,
  verifyRegistrationFeePublic, getCohortsPublic, selectCohortPublic, getRegistrationsAdmin,
  getRegistrationBatchOptionsAdmin, reviewRegistrationAdmin, getCounsellingSessionTypesAdmin,
  createCounsellingSessionTypeAdmin, updateCounsellingSessionTypeAdmin, deleteCounsellingSessionTypeAdmin,
  getCounsellingBookingsAdmin, updateCounsellingBookingAdmin, getMyRegistrationFee,
  getMyRegistrationFeeDetails, createStudentAdmin, getWalkinBatchOptionsAdmin,
  saveAdmissionDetailsPublic,
} from './studentRegistrationControllers';
import { workerData } from 'worker_threads';
import { db } from '../../shared/db';
import { classes, classEnrollments, admins, batchStudents } from '../../shared/schema';
import { sql, and, eq, lte, gte, inArray } from 'drizzle-orm';

console.log("Applying emergency schema migrations...");
db.execute(sql`ALTER TABLE batches ADD COLUMN IF NOT EXISTS is_evaluation boolean DEFAULT false NOT NULL`)
  .then(() => console.log("Emergency migration complete"))
  .catch(e => console.error("Emergency migration failed/already-applied:", e));

import { createBulkNotifications } from '../../shared/notificationHelper';
import { startNotificationJobs, startAttendanceFinalizer } from './cron/notificationJobs';
import { startRecordingCleanupJob } from './cron/recordingCleanupJob';
import { startDiagnosticsCleanupJob } from './cron/diagnosticsCleanupJob';
import { startHealthCheckJob } from './cron/healthCheckJob';
import { startFeeInstallmentJob } from './cron/feeInstallmentJob';
import { startCertificateAutoIssueJob } from './cron/certificateAutoIssueJob';
import { startWhatsAppJob } from './cron/whatsappJob';
import { startClassReminderJob } from './cron/classReminderJob';
import { startAlmiraJob } from './cron/almiraJob';
import { addFile, addLink, addShelves, almiraOptions, almiraUploadUrl, answerFileRequest, askForFile, binAlmiraItems, closeFileRequest, copyOutOfAlmira, createFolder, deleteAlmiraItems, deleteFileRequest, getAlmiraShares, listAlmira, listFileRequests, moveAlmiraItems, openAlmiraItem, restoreAlmiraItems, setAlmiraShares, updateAlmiraItem } from './almiraControllers';
import { getReportCard, listStudentCare, messageStudent } from './studentCareControllers';
import { createStudyTask, deleteStudyTask, listStudyTasks, logStudyTime, markStudyTask, updateStudyTask } from './studyPlanControllers';
import { createVisitor, deleteVisitor, listVisitors, updateVisitor, visitorLeft } from './visitorControllers';
import { getMyEmailPreferences, saveMyEmailPreference } from './emailPreferenceControllers';
import { listOfficeDocuments, previewOfficeDocument, issueOfficeDocument, cancelOfficeDocument } from './officeDocumentControllers';
import { getMyWhatsApp, saveMyWhatsApp, getWhatsAppAdmin, saveWhatsAppSettings, saveContactAdmin, retryMessageAdmin, sendTestMessageAdmin } from './whatsappControllers';
import { askAssistant } from './aiControllers';
import { listFaceProfiles, saveFaceProfile, deleteFaceProfile, saveFaceSettings, getFaceStatus, matchFaces } from './faceControllers';
import { getGeneratorData, previewTimetable, applyTimetable, saveRoom, deleteRoom } from './timetableControllers';
import { getPlatformStatus, getPlatformSettingsAdmin, updatePlatformSettingsAdmin, getServiceHealthAdmin } from './platformControllers';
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
  .onAfterHandle(announceWrites)
  .onStart(() => {
    // startNotificationJobs(); // still disabled - see notificationJobs.ts comment
    startAttendanceFinalizer();
    startRecordingCleanupJob();
    startDiagnosticsCleanupJob();
    startHealthCheckJob();
    startFeeInstallmentJob();
    startCertificateAutoIssueJob();
    startWhatsAppJob();
    startClassReminderJob();
    startAlmiraJob();
  })
  .onBeforeHandle(({ request }: any) => {
    const url = new URL(request.url);
    console.log(`[Scheduling Service] ${request.method} ${url.pathname}`);
  })
  .onBeforeHandle(createMaintenanceGuard(['/health', '/platform/status', '/platform/waitlist/join', '/verify/', '/admin/']))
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
  .get('/admin/site-content/all', getSiteContentAdmin)
  .get('/site-content/blog', getBlogPostsPublic)
  .get('/site-content/blog/:slug', getBlogPostPublic)
  .get('/public/catalogue', getCataloguePublic)
  .post('/admin/site-content/upload-image-url', generateSiteContentImageUploadUrl)
  .patch('/admin/site-content/settings', updateSiteSettingsAdmin)
  .post('/admin/site-content/:type', createSiteContentItem)
  .patch('/admin/site-content/:type/:id', updateSiteContentItem)
  .delete('/admin/site-content/:type/:id', deleteSiteContentItem)
  .post('/site-content/contact', submitContactForm)
  .post('/site-content/callback', requestCallback)
  .get('/admin/contact-submissions', listContactSubmissionsAdmin)
  .patch('/admin/contact-submissions/:id/read', markContactSubmissionReadAdmin)
  .get('/platform/status', getPlatformStatus)
  .get('/admin/platform-settings', getPlatformSettingsAdmin)
  .patch('/admin/platform-settings', updatePlatformSettingsAdmin)
  .get('/admin/platform-health', getServiceHealthAdmin)
  .get('/admin/broadcasts/recipients', getBroadcastRecipients)
  .post('/admin/broadcasts/send', sendBroadcast)
  .get('/admin/broadcasts', listBroadcasts)
  .get('/student/payments', getStudentPayments)
  .get('/student/payments/:id/razorpay-details', getStudentPaymentRazorpayDetails)
  .post('/student/payments/:id/pay', payForBatch)
  .get('/admin/payments', getAdminPayments)
  .get('/admin/payments/:id/razorpay-details', getAdminPaymentRazorpayDetails)
  .post('/admin/payments/:id/remind', remindPayment)
  .get('/student/fee-plans', getMyFeePlansStudent)
  .post('/student/fee-plans/:id/choose', chooseFeePlanTypeStudent)
  .post('/student/fee-plans/:id/payoff/order', createPayoffOrderStudent)
  .post('/student/fee-plans/:id/payoff/verify', verifyPayoffStudent)
  .post('/student/fee-installments/:id/order', createInstallmentOrderStudent)
  .post('/student/fee-installments/:id/verify', verifyInstallmentPaymentStudent)
  .get('/admin/fee-plans', listFeePlansAdmin)
  .post('/admin/fee-plans', createAdHocFeeAdmin)
  .patch('/admin/fee-plans/:id', updateFeePlanAdmin)
  .post('/admin/fee-plans/:id/cancel', cancelFeePlanAdmin)
  .post('/admin/fee-plans/:id/override', grantOverrideAdmin)
  .get('/teacher/classes', getClasses)
  .get('/classes/:classId/roll-call', getClassRollCall)
  .post('/classes/:classId/roll-call', markRollCall)
  .get('/admin/roll-call', getAdminRollCallOverview)
  // Path param renamed :batchId -> :id here only (route registration, not the
  // shared controller) - this path segment already has :id-named siblings
  // elsewhere in this file (e.g. PATCH /admin/batches/:id), and Elysia/
  // memoirist's radix router rejects two different param names at the same
  // trie node ("route already exists with a different parameter name"),
  // which crashed the whole service on boot. Controllers still read
  // params.batchId, so remap it in a thin wrapper instead of touching
  // topicsControllers.ts.
  .get('/admin/batches/:id/topics', (ctx: any) => getBatchTopicsAdmin({ ...ctx, params: { batchId: ctx.params.id } }))
  .post('/admin/batches/:id/topics', (ctx: any) => createTopicAdmin({ ...ctx, params: { batchId: ctx.params.id } }))
  .patch('/admin/topics/:topicId', updateTopicAdmin)
  .delete('/admin/topics/:topicId', deleteTopicAdmin)
  .get('/classes/:classId/topics', getClassTopics)
  .post('/classes/:classId/topics/:topicId/toggle', toggleClassTopicCovered)
  .get('/student/batches/:batchId/topics', getStudentBatchTopics)
  .post('/student/doubts/upload-url', generateDoubtUploadUrl)
  .post('/student/doubts', createDoubt)
  .get('/student/doubts', getStudentDoubts)
  .get('/student/doubts/batch-options', getDoubtBatchOptions)
  .get('/teacher/doubts', getTeacherDoubts)
  .patch('/teacher/doubts/:doubtId', updateDoubt)
  .get('/admin/doubts', getAdminDoubtsOverview)
  .post('/teacher/classes/:classId/notes/upload-url', generateNoteUploadUrl)
  .post('/teacher/classes/:classId/notes', createClassNote)
  .get('/classes/:classId/notes', getClassNotes)
  .get('/classes/:classId/notes/:noteId/view', viewClassNote)
  .delete('/teacher/classes/:classId/notes/:noteId', deleteClassNote)
  .get('/batches/:batchId/resources', getBatchResources)
  .post('/teacher/classes/:classId/homework/upload-url', generateHomeworkUploadUrl)
  .post('/teacher/classes/:classId/homework', createHomework)
  .delete('/teacher/homework/:homeworkId', deleteHomework)
  .get('/classes/:classId/homework', getClassHomework)
  .get('/teacher/assignments', getTeacherAllHomework)
  .get('/teacher/homework/:homeworkId/submissions', getHomeworkSubmissions)
  .patch('/teacher/homework/submissions/:submissionId/grade', gradeHomeworkSubmission)
  .post('/student/homework/:homeworkId/upload-url', generateHomeworkSubmissionUploadUrl)
  .post('/student/homework/:homeworkId/submit', submitHomework)
  .get('/student/assignments', getStudentAllHomework)
  .get('/student/feedback/queue', getStudentFeedbackQueue)
  .post('/student/feedback', submitClassFeedback)
  .get('/admin/teacher-ratings', getAdminTeacherRatings)
  .get('/student/referrals', getMyReferrals)
  .post('/student/referrals', createMyReferral)
  .get('/teacher/referrals', getMyReferrals)
  .post('/teacher/referrals', createMyReferral)
  .get('/admin/referral-settings', getReferralSettings)
  .put('/admin/referral-settings', updateReferralSettings)
  .post('/admin/referrals/:referralId/release-reward', releaseReferralReward)
  .get('/admin/students/:id/admission', getStudentAdmission)
  .put('/admin/students/:id/admission', updateStudentAdmission)
  .get('/student/admission', getMyAdmission)
  .get('/admin/id-cards', getIdCards)
  .get('/admin/fee-credits', listFeeCreditsAdmin)
  .post('/admin/fee-credits', createFeeDeductionAdmin)
  .delete('/admin/fee-credits/:id', deleteFeeDeductionAdmin)
  .post('/admin/fee-installments/:id/collect', collectInstallmentAdmin)
  .get('/admin/receipts', listReceiptsAdmin)
  .get('/admin/office-documents', listOfficeDocuments)
  .post('/admin/office-documents/preview', previewOfficeDocument)
  .post('/admin/office-documents', issueOfficeDocument)
  .post('/admin/office-documents/:id/cancel', cancelOfficeDocument)
  .get('/email-preferences/me', getMyEmailPreferences)
  .put('/email-preferences/me', saveMyEmailPreference)
  .get('/student/fee-records', getMyFeeRecords)
  .get('/teacher/leaves', getMyLeaves)
  .post('/teacher/leaves', requestLeave)
  .post('/teacher/leaves/:id/cancel', cancelMyLeave)
  .get('/admin/leads', listLeads)
  .post('/admin/leads', createLead)
  .put('/admin/leads/:id', updateLead)
  .patch('/admin/leads/:id/stage', moveLead)
  .delete('/admin/leads/:id', deleteLead)
  .get('/admin/leads/:id/notes', listLeadNotes)
  .post('/admin/leads/:id/notes', addLeadNote)
  .get('/admin/expenses', listExpenses)
  .post('/admin/expenses', createExpense)
  .put('/admin/expenses/:id', updateExpense)
  .delete('/admin/expenses/:id', deleteExpense)
  .get('/admin/income-statement', getIncomeStatement)
  .get('/admin/staff', listStaff)
  .post('/admin/staff', createStaff)
  .put('/admin/staff/:id', updateStaff)
  .delete('/admin/staff/:id', deleteStaff)
  .get('/admin/integrations', getIntegrations)
  .get('/notices', listNotices)
  .post('/notices', createNotice)
  .put('/notices/:id', updateNotice)
  .delete('/notices/:id', deleteNotice)
  .get('/calendar-events', listCalendarEvents)
  .post('/calendar-events', createCalendarEvent)
  .put('/calendar-events/:id', updateCalendarEvent)
  .delete('/calendar-events/:id', deleteCalendarEvent)
  .get('/tasks', listTasks)
  .post('/tasks', createTask)
  .put('/tasks/:id', updateTask)
  .patch('/tasks/:id/status', setTaskStatus)
  .delete('/tasks/:id', deleteTask)
  .get('/almira', listAlmira)
  .get('/almira/options', almiraOptions)
  .post('/almira/folders', createFolder)
  .post('/almira/shelves', addShelves)
  .post('/almira/links', addLink)
  .post('/almira/upload-url', almiraUploadUrl)
  .post('/almira/files', addFile)
  .post('/almira/move', moveAlmiraItems)
  .post('/almira/bin', binAlmiraItems)
  .post('/almira/restore', restoreAlmiraItems)
  .post('/almira/delete', deleteAlmiraItems)
  .get('/almira/requests', listFileRequests)
  .post('/almira/requests', askForFile)
  .post('/almira/requests/:id/send', answerFileRequest)
  .post('/almira/requests/:id/close', closeFileRequest)
  .delete('/almira/requests/:id', deleteFileRequest)
  .get('/almira/:id/open', openAlmiraItem)
  .get('/almira/:id/shares', getAlmiraShares)
  .put('/almira/:id/shares', setAlmiraShares)
  .post('/almira/:id/copy', copyOutOfAlmira)
  .patch('/almira/:id', updateAlmiraItem)
  .get('/student-care', listStudentCare)
  .post('/student-care/:studentId/message', messageStudent)
  .get('/student/report-card', getReportCard)
  .get('/report-cards/:studentId', getReportCard)
  .get('/student/study-tasks', listStudyTasks)
  .post('/student/study-tasks', createStudyTask)
  .put('/student/study-tasks/:id', updateStudyTask)
  .post('/student/study-tasks/:id/time', logStudyTime)
  .patch('/student/study-tasks/:id/done', markStudyTask)
  .delete('/student/study-tasks/:id', deleteStudyTask)
  .get('/admin/visitors', listVisitors)
  .post('/admin/visitors', createVisitor)
  .put('/admin/visitors/:id', updateVisitor)
  .post('/admin/visitors/:id/left', visitorLeft)
  .delete('/admin/visitors/:id', deleteVisitor)
  .get('/ideas', listIdeas)
  .post('/ideas', createIdea)
  .put('/ideas/:id', updateIdea)
  .put('/ideas/:id/vote', voteIdea)
  .delete('/ideas/:id', deleteIdea)
  .get('/getting-started', getGettingStarted)
  .get('/admin/leaves', listLeavesAdmin)
  .post('/admin/leaves/:id/review', reviewLeaveAdmin)
  .get('/admin/class-adjustments', listClassAdjustments)
  .get('/admin/classes/:classId/substitutes', getSubstituteOptions)
  .post('/admin/classes/:classId/adjust', adjustClassAdmin)
  .post('/admin/classes/:classId/cancel', cancelClassAdmin)
  .get('/teacher/plans', getMyPlans)
  .post('/teacher/plans', createPlan)
  .post('/teacher/plans/copy', copyPlans)
  .patch('/teacher/plans/:id', updatePlan)
  .delete('/teacher/plans/:id', deletePlan)
  .get('/admin/plans', listPlansAdmin)
  .get('/public/academic-sessions', getSessionsPublic)
  .get('/admin/academic-sessions', listSessionsAdmin)
  .post('/admin/academic-sessions', saveSessionAdmin)
  .put('/admin/academic-sessions/:id', saveSessionAdmin)
  .delete('/admin/academic-sessions/:id', deleteSessionAdmin)
  .post('/admin/academic-sessions/:id/assign-batches', assignBatchesToSession)
  .post('/admin/academic-sessions/:id/copy', copySessionAdmin)
  .get('/admin/study-room', getStudyRoomAdmin)
  .post('/admin/study-room/seats', createSeats)
  .put('/admin/study-room/seats/:id', updateSeat)
  .delete('/admin/study-room/seats/:id', deleteSeat)
  .post('/admin/study-room/slots', saveSlot)
  .put('/admin/study-room/slots/:id', saveSlot)
  .delete('/admin/study-room/slots/:id', deleteSlot)
  .post('/admin/study-room/bookings', createBooking)
  .post('/admin/study-room/bookings/:id/pay', payBooking)
  .post('/admin/study-room/bookings/:id/cancel', cancelBooking)
  .post('/admin/study-room/bookings/:id/approve', approveStudyRequest)
  .post('/admin/study-room/bookings/:id/decline', declineStudyRequest)
  .get('/student/study-bookings', getMyStudyBookings)
  .post('/student/study-bookings', requestStudySeat)
  .delete('/student/study-bookings/:id', withdrawStudyRequest)
  .get('/student/study-room/options', getStudySeatOptions)
  .get('/admin/referrals', getAdminReferrals)
  .patch('/admin/referrals/:referralId', updateReferralStatusAdmin)
  .get('/student/certificates', getMyCertificates)
  .get('/teacher/certificates', getMyCertificates)
  .get('/whatsapp/me', getMyWhatsApp)
  .put('/whatsapp/me', saveMyWhatsApp)
  .get('/admin/whatsapp', getWhatsAppAdmin)
  .put('/admin/whatsapp/settings', saveWhatsAppSettings)
  .put('/admin/whatsapp/contacts/:userId', saveContactAdmin)
  .post('/admin/whatsapp/messages/:id/retry', retryMessageAdmin)
  .post('/admin/whatsapp/test', sendTestMessageAdmin)
  .post('/teacher/ai/ask', askAssistant)
  .get('/admin/face-profiles', listFaceProfiles)
  .put('/admin/face-profiles/:studentId', saveFaceProfile)
  .delete('/admin/face-profiles/:studentId', deleteFaceProfile)
  .put('/admin/face-settings', saveFaceSettings)
  .get('/classes/:classId/face-status', getFaceStatus)
  .post('/classes/:classId/face-match', matchFaces)
  .get('/admin/timetable-generator', getGeneratorData)
  .post('/admin/timetable-generator/preview', previewTimetable)
  .post('/admin/timetable-generator/apply', applyTimetable)
  .post('/admin/rooms', saveRoom)
  .put('/admin/rooms/:id', saveRoom)
  .delete('/admin/rooms/:id', deleteRoom)
  .get('/admin/certificates', getAdminCertificates)
  .post('/admin/certificates', issueCertificateAdmin)
  .post('/admin/certificate-rules', createCertificateRuleAdmin)
  .delete('/admin/certificate-rules/:ruleId', deleteCertificateRuleAdmin)
  .get('/verify/:code', verifyCertificatePublic)
  .get('/admin/document-templates', getDocumentTemplatesAdmin)
  .post('/admin/document-templates/upload-url', generateTemplateBackgroundUploadUrl)
  .post('/admin/document-templates', createDocumentTemplateAdmin)
  .patch('/admin/document-templates/:templateId', updateDocumentTemplateAdmin)
  .delete('/admin/document-templates/:templateId', deleteDocumentTemplateAdmin)
  .get('/library/books', getLibraryCatalog)
  .get('/student/library/issues', getStudentBookIssues)
  .post('/admin/library/upload-cover-url', generateLibraryCoverUploadUrl)
  .post('/admin/library/books', createLibraryBookAdmin)
  .patch('/admin/library/books/:bookId', updateLibraryBookAdmin)
  .delete('/admin/library/books/:bookId', deleteLibraryBookAdmin)
  .get('/admin/library/circulation', getAdminCirculation)
  .post('/admin/library/issue', issueBookAdmin)
  .post('/admin/library/issues/:issueId/return', returnBookAdmin)
  .post('/student/library/requests', requestBookIssue)
  .get('/student/library/requests', getStudentBookRequests)
  .get('/admin/library/requests', getAdminBookRequests)
  .post('/admin/library/requests/:requestId/approve', approveBookRequestAdmin)
  .post('/admin/library/requests/:requestId/reject', rejectBookRequestAdmin)
  .get('/student/batch-change/options', getStudentBatchChangeOptions)
  .post('/student/batch-change/upload-url', generateBatchChangeUploadUrl)
  .post('/student/batch-change', createBatchChangeRequest)
  .get('/student/batch-change', getStudentBatchChangeRequests)
  .get('/admin/batch-change-requests', getAdminBatchChangeRequests)
  .patch('/admin/batch-change-requests/:requestId/decide', decideBatchChangeRequestAdmin)
  .post('/courses', createCourse)
  .patch('/courses/:courseId', updateCourse)
  .delete('/courses/:courseId', deleteCourse)
  .post('/courses/:courseId/submit-review', submitCourseForReview)
  .get('/courses/:courseId', getCourseDetail)
  .post('/courses/:courseId/modules', createModule)
  .delete('/course-modules/:moduleId', deleteModule)
  .post('/course-modules/:moduleId/episodes/upload-url', generateEpisodeUploadUrl)
  .post('/course-modules/:moduleId/episodes', createEpisode)
  .delete('/course-episodes/:episodeId', deleteEpisode)
  .get('/teacher/courses', getTeacherCourses)
  .get('/teacher/courses/batch-options', getTeacherBatchOptionsForCourses)
  .get('/student/courses', getStudentCourses)
  .get('/admin/courses', getAdminCourseReviewQueue)
  .patch('/admin/courses/:courseId/review', reviewCourseAdmin)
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
  .get('/admin/payroll/profiles', getPayProfilesAdmin)
  .put('/admin/payroll/profiles/:teacherId', setPayProfileAdmin)
  .get('/admin/payroll/runs', listPayrollRunsAdmin)
  .post('/admin/payroll/runs', createPayrollRunAdmin)
  .get('/admin/payroll/runs/:id', getPayrollRunAdmin)
  .delete('/admin/payroll/runs/:id', deletePayrollRunAdmin)
  .post('/admin/payroll/runs/:id/recompute', recomputePayrollRunAdmin)
  .post('/admin/payroll/runs/:id/payslips', addPayslipToRunAdmin)
  .post('/admin/payroll/runs/:id/finalize', finalizePayrollRunAdmin)
  .post('/admin/payroll/proof/upload-url', generateTeacherPaymentProofUploadUrl)
  .post('/admin/payroll/payslips/:id/lines', addPayslipLineAdmin)
  .patch('/admin/payroll/payslips/:id/lines/:lineId', updatePayslipLineAdmin)
  .delete('/admin/payroll/payslips/:id/lines/:lineId', deletePayslipLineAdmin)
  .delete('/admin/payroll/payslips/:id', removePayslipAdmin)
  .get('/admin/payroll/payslips/:id/payout-details', getPayslipPayoutDetailsAdmin)
  .post('/admin/payroll/payslips/:id/pay', payPayslipAdmin)
  .get('/teacher/payslips', getMyPayslips)
  .get('/teacher/payslips/:id', getMyPayslipDetail)
  .get('/teacher/payroll/current', getMyCurrentPayroll)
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
  .get('/student/payments/history', getStudentPaymentHistory)
  .get('/student/registration-fee', getMyRegistrationFee)
  .get('/student/registration-fee/details', getMyRegistrationFeeDetails)
  .get('/admin/promo-codes', getPromoCodesAdmin)
  .post('/admin/promo-codes', createPromoCodeAdmin)
  .patch('/admin/promo-codes/:id', updatePromoCodeAdmin)
  .delete('/admin/promo-codes/:id', deletePromoCodeAdmin)
  .get('/teacher/batches', getTeacherBatches)
  .get('/student/batches', getStudentBatches)
  .get('/admin/students-directory', getStudentsDirectory)
  .get('/admin/teachers-directory', getTeachersDirectory)
  .get('/admin/batch-form-data', getBatchFormData)
  .get('/admin/cohorts', getCohortsAdmin)
  .post('/admin/cohorts', upsertCohortAdmin)
  .post('/admin/cohorts/seed-defaults', seedDefaultCohortsAdmin)
  .post('/admin/cohorts/:id', upsertCohortAdmin)
  .delete('/admin/cohorts/:id', deleteCohortAdmin)
  // Public self-serve enrollment chain (LMS spec reconciliation, locked
  // 2026-09-11): register -> counselling -> registration fee -> cohort
  // select -> admin approval -> invite-link. No auth - all pre-account.
  .post('/public/register', registerPublic)
  .get('/public/registrations/:registrationId', getRegistrationPublic)
  .get('/public/counselling/session-types', getCounsellingSessionTypesPublic)
  .put('/public/registrations/:registrationId/admission', saveAdmissionDetailsPublic)
  .post('/public/registrations/:registrationId/counselling-bookings', bookCounsellingSessionPublic)
  .post('/public/counselling-bookings/:bookingId/pay/order', createCounsellingPaymentOrderPublic)
  .post('/public/counselling-bookings/:bookingId/pay/verify', verifyCounsellingPaymentPublic)
  .post('/public/registrations/:registrationId/registration-fee/order', createRegistrationFeeOrderPublic)
  .post('/public/registrations/:registrationId/registration-fee/verify', verifyRegistrationFeePublic)
  .get('/public/cohorts', getCohortsPublic)
  .post('/public/registrations/:registrationId/select-cohort', selectCohortPublic)
  .get('/admin/registrations', getRegistrationsAdmin)
  .get('/admin/registrations/:registrationId/batch-options', getRegistrationBatchOptionsAdmin)
  .patch('/admin/registrations/:registrationId/review', reviewRegistrationAdmin)
  .get('/admin/counselling-session-types', getCounsellingSessionTypesAdmin)
  .post('/admin/counselling-session-types', createCounsellingSessionTypeAdmin)
  .patch('/admin/counselling-session-types/:id', updateCounsellingSessionTypeAdmin)
  .delete('/admin/counselling-session-types/:id', deleteCounsellingSessionTypeAdmin)
  .get('/admin/counselling-bookings', getCounsellingBookingsAdmin)
  .patch('/admin/counselling-bookings/:id', updateCounsellingBookingAdmin)
  .get('/admin/teachers/:id', getTeacherDetailAdmin)
  .patch('/admin/teachers/:id', updateTeacherAdmin)
  // Admin-direct "walk-in" student creation (CLAUDE.md "Admin-direct path") -
  // skips counselling/registration-fee/approval, unlike the public chain above.
  // Static /admin/students/walkin-batch-options must be registered before the
  // dynamic /admin/students/:id below - Elysia matched :id first otherwise,
  // swallowing "walkin-batch-options" as the id param (confirmed via a live
  // 500: "invalid input syntax for type uuid").
  .get('/admin/students/walkin-batch-options', getWalkinBatchOptionsAdmin)
  .post('/admin/students', createStudentAdmin)
  .get('/admin/students/:id', getStudentDetailAdmin)
  .patch('/admin/students/:id', updateStudentAdmin)
  .post('/admin/batches/create-manual', createManualBatch)
  .get('/admin/batches', getAllBatches)
  .delete('/admin/batches', deleteBatchesAdmin)
  .post('/admin/batches/restore', restoreBatchesAdmin)
  .delete('/admin/batches/permanent', permanentlyDeleteBatchesAdmin)
  .get('/admin/batches/stats', getBatchesStats)
  .patch('/admin/batches/:id', editBatch)
  .get('/admin/batches/:id/timetable', getBatchTimetableAdmin)
  .patch('/admin/classes/:classId', updateClassAdmin)
  .get('/admin/schedule', getAdminSchedule)
  .get('/admin/dashboard-stats', getAdminDashboardStats)
  .get('/teacher/attention', getTeacherAttention)
  .patch('/student/doubts/:doubtId', editMyDoubt)
  .delete('/student/doubts/:doubtId', withdrawMyDoubt)
  .delete('/student/referrals/:referralId', withdrawMyReferral)
  .delete('/teacher/referrals/:referralId', withdrawMyReferral)
  .delete('/student/library/requests/:requestId', withdrawMyBookRequest)
  .delete('/student/batch-change/:requestId', withdrawMyBatchChange)
  .patch('/teacher/homework/:homeworkId', updateHomework)
  .patch('/admin/certificate-rules/:ruleId', updateCertificateRule)
  .delete('/admin/certificates/:certificateId', revokeCertificate)
  .get('/', () => ({ status: 'ok', service: 'scheduling-service' }))
  .get('/health', () => ({ status: 'ok', service: 'scheduling-service' }));

app.listen({
  port: Number(port),
  hostname: '0.0.0.0'
}, () => {
  console.log(`Scheduling & Session Host Service is running on http://${app.server?.hostname}:${app.server?.port}`);
});

// --- Automated Notification Intervals ---

// 1. Class reminders live in cron/classReminderJob.ts.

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

// 3. Teacher No-Show Checker (Runs every 5 mins) - alerts admins when a class's
// scheduled start has passed by more than 10 minutes and nobody has published
// any track yet. Only online classes: nobody joins one held in a room, so its
// teacher would always look absent. `recordingStartedAt` is only ever set the moment someone's
// mic/cam/screen actually goes live in the room, so a still-null value at this
// point means nobody is actually running it. A class is APPROVED until someone
// joins, then ACTIVE, so both count; the one-hour limit stops old classes alerting. This is a "someone joined" proxy, not "the teacher specifically joined"
// - Phase 7's per-participant attendance table will make this precise; good
// enough heuristic until then.
setInterval(async () => {
  try {
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
    const overdueClasses = await db.select().from(classes)
      .where(and(inArray(classes.status, ['APPROVED', 'ACTIVE']), eq(classes.mode, 'ONLINE'), eq(classes.isEvaluation, false),
        lte(classes.scheduledFor, tenMinAgo), gte(classes.scheduledFor, new Date(Date.now() - 60 * 60 * 1000))));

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
      await setCache(notifKey, 'true', 0); // Permanent flag - one alert per class
    }
  } catch (err) {
    console.error('[Cron] Error checking teacher no-shows:', err);
  }
}, 5 * 60 * 1000);
// Reload
