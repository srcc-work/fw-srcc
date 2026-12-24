import { pgTable, uuid, text, timestamp, integer, pgEnum, primaryKey, bigint, boolean, unique, doublePrecision, index, uniqueIndex, jsonb, date, serial, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

export const classStatusEnum = pgEnum('class_status', ['PENDING', 'APPROVED', 'ACTIVE', 'COMPLETED']);
// Manual teacher roll-call, not derived from LiveKit presence (see
// classParticipantSessions above for the auto-derived signal, kept separate
// and unrelated - locked 2026-09-11, "LMS spec reconciliation" in CLAUDE.md).
export const attendanceStatusEnum = pgEnum('attendance_status', ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']);
// 'livekit' = LiveKit Cloud per-track egress (server-side, unlimited participants,
// counts against the account's egress-minute quota). 'client' = the teacher's own
// browser captures every participant's tracks via MediaRecorder and uploads them
// directly to S3 - zero LiveKit egress cost, but capture only exists inside the
// teacher's open tab. 'economy' = also teacher-browser/direct-S3 (same zero-egress-
// cost path as 'client'), but records ONLY the screenshare video track, with its
// audio built by mixing the teacher's mic + every subscribed student's mic
// client-side via WebAudio into one track - see frontends/teach/src/lib/
// economyAudioMixer.ts and clientRecorder.ts's 'economy' TrackType. Live
// camera/mic streaming between participants is completely unaffected either way;
// this only controls what gets recorded. Defined here (not next to bundles/batches
// further down) because classes.recordingMode below references it, and pgEnum
// consts aren't hoisted - declaring it after first use throws a TDZ
// ReferenceError at module load.
export const recordingModeEnum = pgEnum('recording_mode', ['livekit', 'client', 'economy']);
// 'whiteboard' = today's behavior: teacher's Excalidraw strokes live-sync to
// students over a LiveKit data-channel + get relayed/persisted through
// chat-webhook-service's ws-handler for history/replay. 'screenshare' = the
// teacher's whiteboard is only ever shown to students via a real LiveKit
// screenshare track (no data-channel sync, no whiteboard_events writes for
// that class) - same pipeline a teacher sharing slides already uses. Declared
// here (not next to bundles/batches further down) for the same pgEnum
// hoisting reason as recordingModeEnum above.
export const whiteboardModeEnum = pgEnum('whiteboard_mode', ['whiteboard', 'screenshare']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  // Not .unique() directly - see emailUniqueWhenActive below. A soft-deleted
  // user keeps this row (data/FK integrity) but their email gets moved to
  // emailAtDeletion and this column rewritten to a freed placeholder, so the
  // original address can be reused by a brand-new signup immediately.
  email: text('email').notNull(),
  // Platform-wide moderation (admin-only, distinct from Phase 8's course/batch-level
  // teacher-initiated restrictions in course_restrictions) - a banned/suspended user
  // is blocked at authMiddleware.verifyToken(), before any request reaches a service.
  isBanned: boolean('is_banned').default(false).notNull(),
  suspendedUntil: timestamp('suspended_until'),
  statusReason: text('status_reason'),
  statusChangedBy: uuid('status_changed_by'),
  statusChangedAt: timestamp('status_changed_at'),
  // Soft-delete: set by admin "Delete" action (ModerationMenu). GoTrue identity is
  // hard-deleted at the same time (frees the email at the auth layer too, kills
  // login instantly), but this row survives - recordings/classes/chat/exams etc
  // still reference users.id, and classes.teacherId is onDelete:'restrict' so a
  // real row delete would fail anyway once a teacher has taught a class.
  deletedAt: timestamp('deleted_at'),
  deletedBy: uuid('deleted_by'),
  // Original address, preserved for support/audit lookup once `email` above has
  // been overwritten with a freed placeholder.
  emailAtDeletion: text('email_at_deletion'),
  // Mirrors Supabase auth.users.email_confirmed_at (source of truth, checked live on
  // every request in authMiddleware.verifyTokenRaw) - this column is a read cache for
  // admin listing/filtering only, opportunistically synced to true the first time a
  // confirmed user is seen. Never itself the gate that lets a request through.
  emailVerified: boolean('email_verified').default(false).notNull(),
  // Public Supabase Storage URL - set via the same signed-upload-URL flow
  // as class notes (generateUploadUrl in storageUrl.ts), never a raw client-
  // supplied URL. Nullable: most users have no picture, falls back to the
  // initials Avatar everywhere it's rendered.
  avatarUrl: text('avatar_url'),
}, (table) => ({
  // Partial unique index: email only has to be unique among non-deleted users,
  // so a freed placeholder + a brand-new signup with the original address can
  // coexist.
  emailUniqueWhenActive: uniqueIndex('users_email_unique_active').on(table.email).where(sql`${table.deletedAt} is null`),
}));

// --- Admission record ---------------------------------------------------------------

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

/** Shape shared by the public admission step, the admin form and student_profiles. */
export type AdmissionDetails = {
  dateOfBirth?: string | null; // YYYY-MM-DD
  bloodGroup?: string | null;
  schoolName?: string | null;
  courseName?: string | null;
  academicSessionId?: string | null;
  address?: string | null;
  city?: string | null;
  pincode?: string | null;
  fatherName?: string | null;
  fatherPhone?: string | null;
  fatherEmail?: string | null;
  fatherOccupation?: string | null;
  motherName?: string | null;
  motherPhone?: string | null;
  motherEmail?: string | null;
  motherOccupation?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  referredByName?: string | null;
};

export const students = pgTable('students', {
  id: uuid('id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  phone: text('phone'),
  state: text('state'),
  location: text('location'),
  preferredLanguage: text('preferred_language'),
  // Real per-account flexibility flag, distinct from teacherApplications.flexibleHours
  // (that one lives only on the pre-conversion lead form and never carries over to a
  // real account) - lets admin batch-scheduling warnings soften/skip a schedule
  // conflict when this person has actually said they can accommodate it anyway.
  flexibleHours: boolean('flexible_hours').default(false).notNull(),
});

export const teachers = pgTable('teachers', {
  id: uuid('id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  phone: text('phone'),
  state: text('state'),
  location: text('location'),
  preferredLanguage: text('preferred_language'),
  qualification: text('qualification'),
  yearsExperience: integer('years_experience'),
  subjectsTaught: text('subjects_taught'), // JSON string array, e.g. '["Physics","Mathematics"]'
  bio: text('bio'),
  verified: boolean('verified').default(false).notNull(),
  flexibleHours: boolean('flexible_hours').default(false).notNull(),
});

export const admins = pgTable('admins', {
  id: uuid('id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  department: text('department'),
});

// Public Career/Apply page for teacher candidates (LMS spec reconciliation,
// locked in CLAUDE.md - "un-cruffed" from the earlier removed
// teacher_applications concept). A pre-account lead, not a users row - only
// turns into a real teachers account once admin approves it (see
// createdUserId below, set by provisionInvitedAccount at approval time).
export const teacherApplicationStatusEnum = pgEnum('teacher_application_status', ['PENDING', 'SHORTLISTED', 'REJECTED', 'APPROVED']);

export const teacherApplications = pgTable('teacher_applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  state: text('state'),
  qualification: text('qualification'),
  yearsExperience: integer('years_experience'),
  subjects: text('subjects'), // JSON string array, e.g. '["Physics","Mathematics"]'
  preferredMode: text('preferred_mode'), // 'online' | 'offline' | 'hybrid', free text - no fixed option set yet
  availability: text('availability'),
  // Answers to admin-defined extra form-builder fields (CMS `formdef/apply`),
  // keyed by field key. Core columns above stay authoritative for core fields.
  extraAnswers: jsonb('extra_answers'),
  resumePath: text('resume_path'), // signed via signRecordingUrl on read, same as every other upload
  status: teacherApplicationStatusEnum('status').default('PENDING').notNull(),
  reviewNote: text('review_note'),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at'),
  // Set once APPROVED actually provisions the account - lets the admin UI
  // show "account created" instead of just "approved" with nothing to show for it.
  createdUserId: uuid('created_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Public self-serve student enrollment chain (LMS spec reconciliation, locked
// 2026-09-11): register -> optional counselling -> registration fee ->
// select cohort -> admin approval -> invite-link. A pre-account lead, same
// shape/pattern as teacherApplications above - only becomes a real students
// account (and gets added to a batch) once admin approves it.

export const counsellingSessionTypes = pgTable('counselling_session_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  durationMinutes: integer('duration_minutes').default(30).notNull(),
  feeAmount: integer('fee_amount').default(0).notNull(), // ₹, 0 = free session
  active: boolean('active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const registrationStatusEnum = pgEnum('registration_status', [
  'REGISTERED', 'REG_FEE_PAID', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED',
]);

export const studentRegistrations = pgTable('student_registrations', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  state: text('state'),
  grade: text('grade'), // "XI" | "XII", free text - matches cohorts.grade convention
  extraAnswers: jsonb('extra_answers'), // admin-defined extra fields, see teacherApplications.extraAnswers
  // Full admission form (parents, DOB, address...) captured before the account
  // exists; copied into student_profiles on approval. Never returned by the
  // public registration read - it is personal data behind an unauthenticated id.
  admissionDetails: jsonb('admission_details').$type<AdmissionDetails>(),
  referralCode: text('referral_code'),
  status: registrationStatusEnum('status').default('REGISTERED').notNull(),
  // Snapshot of platformSettings.registrationFeeAmount at registration time,
  // so a later admin rate change doesn't retroactively change what an
  // in-flight applicant owes.
  registrationFeeAmount: integer('registration_fee_amount').notNull(),
  razorpayOrderId: text('razorpay_order_id'),
  razorpayPaymentId: text('razorpay_payment_id'),
  regFeePaidAt: timestamp('reg_fee_paid_at'),
  selectedCohortId: uuid('selected_cohort_id').references(() => cohorts.id, { onDelete: 'set null' }),
  reviewNote: text('review_note'),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at'),
  // Which actual section this applicant landed in - admin picks a specific
  // batch (section) within the chosen cohort at approval time, since section
  // capacity balancing is an admin judgment call, not something the public
  // form should decide.
  assignedBatchId: uuid('assigned_batch_id').references(() => batches.id, { onDelete: 'set null' }),
  createdUserId: uuid('created_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const counsellingBookingStatusEnum = pgEnum('counselling_booking_status', ['SCHEDULED', 'COMPLETED', 'CANCELLED']);

// Declared here (earlier than its historical spot near the `payments` table
// further down) because counsellingBookings needs it - module-level `const`
// pgEnum calls execute in file order, referencing one declared later would
// throw a temporal-dead-zone ReferenceError at import time. `payments` below
// still just uses this same binding, not a second declaration.
export const paymentStatusEnum = pgEnum('payment_status', ['pending', 'paid', 'failed', 'refunded']);

export const counsellingBookings = pgTable('counselling_bookings', {
  id: uuid('id').primaryKey().defaultRandom(),
  registrationId: uuid('registration_id').references(() => studentRegistrations.id, { onDelete: 'cascade' }).notNull(),
  sessionTypeId: uuid('session_type_id').references(() => counsellingSessionTypes.id, { onDelete: 'restrict' }).notNull(),
  scheduledAt: timestamp('scheduled_at').notNull(),
  status: counsellingBookingStatusEnum('status').default('SCHEDULED').notNull(),
  feeAmount: integer('fee_amount').default(0).notNull(), // snapshot from the session type at booking time
  paymentStatus: paymentStatusEnum('payment_status').default('pending').notNull(), // 'paid' immediately when feeAmount is 0
  razorpayOrderId: text('razorpay_order_id'),
  razorpayPaymentId: text('razorpay_payment_id'),
  adminNotes: text('admin_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classes = pgTable('classes', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id'), // Reference to the batch
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'restrict' }).notNull(),
  teacherName: text('teacher_name'),
  title: text('title').notNull(),
  scheduledFor: timestamp('scheduled_for').notNull(),
  duration: integer('duration').default(60).notNull(), // Duration in minutes
  status: classStatusEnum('status').default('PENDING').notNull(),
  recordingUrl: text('recording_url'),
  recordingStartedAt: bigint('recording_started_at', { mode: 'number' }),
  endedAt: timestamp('ended_at'),
  // Copied from the owning batch when this class is generated (see
  // generateBatchSchedule) - the actual enforcement point: track-publish
  // recording start (chat-webhook-service webhook.ts) and the manual
  // "sync recording" endpoint both check THIS column, not the batch/bundle,
  // so a later bundle/batch policy edit never silently changes a class that
  // already happened or is already scheduled.
  recordingEnabled: boolean('recording_enabled').default(true).notNull(),
  recordingExpiryDays: integer('recording_expiry_days').default(28).notNull(),
  // Copied from the owning batch at schedule-generation time, same as
  // recordingEnabled above, then frozen - this is what the recording code
  // actually reads to decide LiveKit egress vs. client-side capture.
  recordingMode: recordingModeEnum('recording_mode').default('client').notNull(),
  // Copied from the owning batch at schedule-generation time, same as
  // recordingEnabled above - the actual enforcement point both classroom join
  // endpoints read to decide the teacher/student whiteboard UI for this class.
  whiteboardMode: whiteboardModeEnum('whiteboard_mode').default('screenshare').notNull(),
  studentCamEnabled: boolean('student_cam_enabled').default(true).notNull(),
  studentMicEnabled: boolean('student_mic_enabled').default(true).notNull(),
  studentScreenshareEnabled: boolean('student_screenshare_enabled').default(true).notNull(),
  isEvaluation: boolean('is_evaluation').default(false).notNull(),
  mode: text('mode').default('ONLINE').notNull(), // 'ONLINE' | 'OFFLINE'
  roomName: text('room_name'), // set for OFFLINE classes
});

export const classRecordings = pgTable('class_recordings', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  egressId: text('egress_id').unique(),
  identity: text('identity'), // Participant identity or 'composite'
  type: text('type').notNull(), // 'PARTICIPANT', 'TRACK', 'COMPOSITE'
  trackType: text('track_type'), // 'camera' | 'microphone' | 'screen' | 'screen_audio'
  url: text('url').notNull(),
  // The track's real publish time (when track_published fired) - used for
  // "when did this person's camera/mic turn on" display, NOT frame-accurate
  // playback sync: a track can sit queued for a long time waiting for a free
  // egress slot (see recording-service's EGRESS_LIMIT), so this can be well
  // before the recorded file's actual frame 0.
  startedAt: bigint('started_at', { mode: 'number' }),
  // The real instant this file's egress actually started recording (Date.now()
  // right after LiveKit accepted startTrackEgress) - the correct anchor for
  // playback-sync math in the replay player, since it's frame 0's real-world
  // timestamp. Null on rows recorded before this column existed; callers must
  // fall back to startedAt for those.
  actualStartedAt: bigint('actual_started_at', { mode: 'number' }),
  endedAt: bigint('ended_at', { mode: 'number' }), // Filled in on egress_ended webhook
  segmentIndex: integer('segment_index').default(0), // 0 = first, 1 = after rejoin, etc.
  // 'livekit' | 'client' | null (rows written before this column existed). Purely
  // a debugging/triage aid - classes.recordingMode is the actual source of truth
  // for which path a class used; this just avoids a join to check it per-row.
  source: text('source'),
  // JSON.stringify'd per-segment stats (currently: audio avgRms/silenceRatioPct
  // from micAudioGraph.ts's analyser tap, client-mode mic tracks only) - a
  // free-form text blob rather than jsonb to match this schema's existing
  // convention (see notifications.metadata) since there are no jsonb columns
  // elsewhere. Null for video tracks and rows written before this existed.
  metadata: text('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Logs unclean exits (tab close, crash) and egress failures per participant per class
export const recordingIncidents = pgTable('recording_incidents', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  participantIdentity: text('participant_identity').notNull(), // e.g. "abc-def-123-student"
  participantId: uuid('participant_id').references(() => users.id, { onDelete: 'set null' }),
  incidentType: text('incident_type').notNull(), // 'UNCLEAN_EXIT' | 'RECORDING_FAILED' | 'EGRESS_TIMEOUT' | 'FORCED_DISCONNECT'
  metadata: text('metadata'), // JSON: { userAgent, trackTypes, activeEgresses, timestamp }
  resolved: boolean('resolved').default(false).notNull(), // true once egress_ended confirms all tracks saved
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// General-purpose client-side diagnostic stream - video/audio track loss,
// LiveKit room reconnects, the classroom WS relay dropping, uncaught JS
// errors, and anything else worth capturing at the moment it actually
// happens client-side. Exists so a real incident (a student's video
// freezing, audio cutting out) can be diagnosed by querying this table
// instead of reconstructing it after the fact from CloudWatch/LiveKit
// webhooks/DB state, which is slow and often incomplete (many client-only
// failure modes - e.g. a track muted locally, a WS closing without a
// clean webhook - never touch the backend at all otherwise).
export const clientDiagnostics = pgTable('client_diagnostics', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  participantIdentity: text('participant_identity'), // e.g. "abc-def-123-teacher"; null for pre-join/non-classroom errors
  // 'TRACK_MUTED' | 'TRACK_UNMUTED' | 'TRACK_SUBSCRIPTION_FAILED' |
  // 'ROOM_RECONNECTING' | 'ROOM_RECONNECTED' | 'ROOM_DISCONNECTED' |
  // 'CONNECTION_QUALITY_POOR' | 'CONNECTION_QUALITY_RECOVERED' |
  // 'WS_RELAY_CLOSED' | 'WS_RELAY_RECONNECTED' | 'RECORDING_ERROR' |
  // 'JS_ERROR' | 'UNHANDLED_REJECTION' - open-ended on purpose, same
  // reasoning as recordingIncidents.incidentType and serviceHealthChecks.
  eventType: text('event_type').notNull(),
  severity: text('severity').notNull(), // 'info' | 'warning' | 'error'
  message: text('message'),
  metadata: text('metadata'), // JSON, shape varies per eventType
  // The client's own Date.now() at the moment of the event, not when the
  // server received it - during exactly the network trouble this table
  // exists to diagnose, server-receipt time can lag or arrive out of
  // order (a batch of queued events flushing late after a reconnect).
  clientTimestamp: bigint('client_timestamp', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  classIdTimestampIdx: index('client_diagnostics_class_id_timestamp_idx').on(table.classId, table.clientTimestamp),
}));

// Per-participant join/leave intervals for a class, used to compute real
// attendance (Present >80%, Partial 40-80%, Absent <40% of class duration).
// Dual-written alongside the `messages` system-event rows in
// handleSystemEvent() (chat-webhook-service/src/ws-handler.ts) so both share
// the exact same debounced (8s) join/leave signal - a user can have multiple
// rows per class if they reconnect (rejoins open a new row).
export const classParticipantSessions = pgTable('class_participant_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  role: text('role'), // 'teacher' | 'student' - from the LiveKit identity suffix
  sessionId: text('session_id'), // LiveKit room session SID, same convention as messages.sessionId
  joinedAt: bigint('joined_at', { mode: 'number' }).notNull(),
  leftAt: bigint('left_at', { mode: 'number' }), // null while still in the room
  durationSeconds: integer('duration_seconds'), // filled in once leftAt is set
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classEnrollments = pgTable('class_enrollments', {
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.classId, table.studentId] }),
}));

// Manual per-class roll-call, one row per student per class - the teacher
// marks this during/after the class, it is never inferred from
// classParticipantSessions (see comment above that table for why).
export const attendanceRecords = pgTable('attendance_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  status: attendanceStatusEnum('status').notNull(),
  markedBy: uuid('marked_by').references(() => users.id, { onDelete: 'set null' }),
  markedAt: timestamp('marked_at').defaultNow().notNull(),
}, (table) => ({
  uniqueClassStudent: unique().on(table.classId, table.studentId),
}));

// Course Plans (CLAUDE.md admin IA "Batches & Course Plans", locked) -
// structured per-subject topic/chapter tracker with a completion flag per
// class taught, not a document upload. One `batches` row IS a subject-slot
// (has its own teacherId/subject, see batches table above), so topics are
// scoped to batchId, not cohortId - each subject-slot has its own syllabus.
export const topics = pgTable('topics', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Completion is row-presence, not a boolean column - a topic is "covered"
// for a class iff a row exists here. Teacher toggles by insert/delete
// (see markTopicCovered), matching the "completion flag per class taught"
// wording without needing a separate covered:boolean that could drift out
// of sync with markedBy/markedAt.
export const classTopicsCovered = pgTable('class_topics_covered', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  topicId: uuid('topic_id').references(() => topics.id, { onDelete: 'cascade' }).notNull(),
  markedBy: uuid('marked_by').references(() => users.id, { onDelete: 'set null' }),
  markedAt: timestamp('marked_at').defaultNow().notNull(),
}, (table) => ({
  uniqueClassTopic: unique().on(table.classId, table.topicId),
}));

// Doubt Management module (LMS spec reconciliation, locked in CLAUDE.md) -
// a ticket-style queue distinct from the 1:1 inboxConversations/messages
// system below. Student submits a doubt against one of their enrolled
// batches (subject + teacher come from that batch), teacher works a queue.
export const doubtStatusEnum = pgEnum('doubt_status', ['NEW', 'IN_PROGRESS', 'ANSWERED', 'RESOLVED']);

export const doubts = pgTable('doubts', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  // Denormalized from batches.teacherId/subject at creation time - a doubt
  // stays addressed to the teacher who owned the batch when it was asked,
  // even if the batch is later reassigned.
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'set null' }),
  subject: text('subject').notNull(),
  question: text('question').notNull(),
  description: text('description'),
  attachmentPath: text('attachment_path'), // signed via signRecordingUrl on read, same as every other upload
  status: doubtStatusEnum('status').default('NEW').notNull(),
  answer: text('answer'),
  answerAttachmentPath: text('answer_attachment_path'),
  answeredBy: uuid('answered_by').references(() => users.id, { onDelete: 'set null' }),
  answeredAt: timestamp('answered_at'),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  sessionId: text('session_id'), // unique LiveKit room session SID
  senderId: uuid('sender_id').references(() => users.id, { onDelete: 'restrict' }).notNull(),
  content: text('content').notNull(),
  timestamp: bigint('timestamp', { mode: 'number' }), // Explicit Unix ms timestamp
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const examStatusEnum = pgEnum('exam_status', ['DRAFT', 'PUBLISHED', 'CLOSED']);

export const exams = pgTable('exams', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id'), // FK added after batches table is defined below
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  description: text('description'),
  maxScore: integer('max_score').notNull(),
  startTime: timestamp('start_time'),
  endTime: timestamp('end_time'),
  durationMinutes: integer('duration_minutes').default(60),
  status: examStatusEnum('status').default('DRAFT').notNull(),
  category: text('category').default('General'),
  questionsJsonb: text('questions_jsonb').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const examCheatLogs = pgTable('exam_cheat_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  submissionId: uuid('submission_id').references(() => submissions.id, { onDelete: 'cascade' }),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  examId: uuid('exam_id').references(() => exams.id, { onDelete: 'cascade' }).notNull(),
  eventType: text('event_type').notNull(), // 'TAB_SWITCH', 'COPY_PASTE', 'BLUR', 'RIGHT_CLICK'
  details: text('details'),
  timestamp: bigint('timestamp', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const submissions = pgTable('submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  examId: uuid('exam_id').references(() => exams.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  status: text('status').default('IN_PROGRESS').notNull(),
  answersJsonb: text('answers_jsonb').default('{}').notNull(), // Student answers stored as custom JSON array
  score: integer('score'), // Calculated score (optional/nullable until graded)
  teacherFeedback: text('teacher_feedback'),
  startedAt: bigint('started_at', { mode: 'number' }),
  submittedAt: bigint('submitted_at', { mode: 'number' }), // set when status flips to SUBMITTED - lets the result view show real "time taken"
  strikes: integer('strikes').default(0).notNull(),
  // Absolute deadline stamped once at startExam time (startedAt + exam.durationMinutes,
  // capped by exam.endTime) - the server checks THIS on every request instead of trusting
  // the client's clock/timer, so a student can't out-run the timer by editing local JS.
  expiresAt: bigint('expires_at', { mode: 'number' }),
});

export const whiteboardEvents = pgTable('whiteboard_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  sessionId: text('session_id'), // unique LiveKit room session SID
  senderId: uuid('sender_id').references(() => users.id, { onDelete: 'restrict' }).notNull(),
  eventType: text('event_type').notNull(), // 'UPDATE_BOARD', 'CLEAR_BOARD', 'FULL_SYNC', etc.
  payloadJsonb: text('payload_jsonb').notNull(),
  timestamp: bigint('timestamp', { mode: 'number' }).notNull(), // Unix ms timestamp
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  // Every read path (full replay today, windowed /whiteboard/history going
  // forward) filters by class_id and ranges over timestamp - this table had
  // ZERO secondary index before (confirmed via pg_indexes, only the PK on id),
  // meaning every one of those queries has always been a full sequential scan.
  // Cheap now (table's back down to ~300MB post-cleanup) but was actively
  // making the OOM-crash query slower to even fail, and would matter a lot
  // more once classes accumulate again.
  classIdTimestampIdx: index('whiteboard_events_class_id_timestamp_idx').on(table.classId, table.timestamp),
}));

export const pollStatusEnum = pgEnum('poll_status', ['OPEN', 'CLOSED']);
export const pollQuestionTypeEnum = pgEnum('poll_question_type', ['OBJECTIVE', 'SUBJECTIVE']);

export const polls = pgTable('polls', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  sessionId: text('session_id'), // LiveKit room session SID, same convention as messages.sessionId
  createdByTeacherId: uuid('created_by_teacher_id').references(() => users.id, { onDelete: 'restrict' }).notNull(),
  questionText: text('question_text').notNull(),
  questionType: pollQuestionTypeEnum('question_type').notNull(),
  optionsJsonb: text('options_jsonb'), // JSON string array, OBJECTIVE only, null for SUBJECTIVE
  correctAnswer: text('correct_answer').notNull(), // exact option string (OBJECTIVE), or the reference answer fuzzy-matched against (SUBJECTIVE)
  durationSeconds: integer('duration_seconds').notNull(), // teacher-set per poll, no system default
  status: pollStatusEnum('status').default('OPEN').notNull(),
  startedAt: bigint('started_at', { mode: 'number' }).notNull(),
  // startedAt + durationSeconds*1000 - the actual server-enforced submission deadline,
  // checked at POLL_SUBMIT time regardless of what the client's own countdown UI shows.
  closesAt: bigint('closes_at', { mode: 'number' }).notNull(),
  closedAt: bigint('closed_at', { mode: 'number' }), // actual finalize time, may lag closesAt slightly
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pollSubmissions = pgTable('poll_submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  pollId: uuid('poll_id').references(() => polls.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  answerText: text('answer_text').notNull(),
  isCorrect: boolean('is_correct').notNull(), // binary - post fuzzy-threshold for SUBJECTIVE, ranking never uses a continuous score
  similarityScore: integer('similarity_score'), // 0-100, SUBJECTIVE only - silent debug/transparency column, not surfaced in UI
  submittedAt: bigint('submitted_at', { mode: 'number' }).notNull(),
  timeTakenMs: integer('time_taken_ms').notNull(), // precomputed submittedAt - poll.startedAt, so ranking never recomputes it at read time
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  // DB-level backstop for "one submission per user per poll" - belt-and-suspenders
  // alongside the app-level check in the WS handler.
  onePerUserPerPoll: unique().on(table.pollId, table.studentId),
}));

export const timetableStatusEnum = pgEnum('timetable_status', ['UPCOMING', 'ONGOING', 'EXPIRED', 'COMPLETED']);

export const timetables = pgTable('timetables', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id'), // Link to batch
  scheduledDate: timestamp('scheduled_date').notNull(),
  dayOfWeek: text('day_of_week').notNull(),
  startTime: text('start_time').notNull(),
  endTime: text('end_time').notNull(),
  agenda: text('agenda'),
  status: timetableStatusEnum('status').default('UPCOMING').notNull(),
  allocatedDurationMinutes: integer('allocated_duration_minutes').notNull(),
  spentDurationMinutes: integer('spent_duration_minutes'),
  startedAt: bigint('started_at', { mode: 'number' }),
  endedAt: bigint('ended_at', { mode: 'number' }),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- Chat System ----------------------------------------------------------------

export const inboxConversationTypeEnum = pgEnum('inbox_conversation_type', ['DIRECT', 'BATCH_GROUP']);

export const inboxConversations = pgTable('inbox_conversations', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: inboxConversationTypeEnum('type').notNull(),
  batchId: uuid('batch_id'), // Link to batches
  title: text('title'),
  metadata: text('metadata'), // JSON string for extra config
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const inboxParticipantsRoleEnum = pgEnum('inbox_participant_role', ['MEMBER', 'ADMIN']);

export const inboxParticipants = pgTable('inbox_participants', {
  conversationId: uuid('conversation_id').references(() => inboxConversations.id, { onDelete: 'cascade' }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  role: inboxParticipantsRoleEnum('role').default('MEMBER').notNull(),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
  lastReadAt: timestamp('last_read_at').defaultNow().notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.conversationId, table.userId] }),
}));

export const inboxMessages = pgTable('inbox_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  conversationId: uuid('conversation_id').references(() => inboxConversations.id, { onDelete: 'cascade' }).notNull(),
  senderId: uuid('sender_id').references(() => users.id, { onDelete: 'restrict' }).notNull(),
  content: text('content').notNull(),
  attachmentUrl: text('attachment_url'),
  replyToId: uuid('reply_to_id'), // Self-referencing FK added via raw SQL or handled at application level if needed
  isDeleted: boolean('is_deleted').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- Notification System ---------------------------------------------------------

export const notificationCategoryEnum = pgEnum('notification_category', ['CLASS', 'BATCH', 'EXAM', 'ENROLLMENT', 'SYSTEM', 'CHAT', 'SCHEDULE', 'BROADCAST']);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  category: notificationCategoryEnum('category').notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  metadata: text('metadata'),
  read: boolean('read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// One row per registered device (a user can have several - phone + tablet, or a
// reinstall that mints a new Expo token before the old one expires). `token` is
// the unique key so re-registering the same device just refreshes `userId`/
// `updatedAt` (device handed to a different account) instead of duplicating.
export const pushTokens = pgTable('push_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  token: text('token').notNull().unique(),
  platform: text('platform'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- Admin Broadcasts (custom in-app + email messages to a role/filtered
// recipient set) --------------------------------------------------------------
// Compose-time record only - per-recipient delivery/read-state lives in the
// individual `notifications` rows created for each recipient at send time.
// filters/recipientIds/channels follow this file's existing `text` + JSON.stringify
// convention (see `notifications.metadata` above) rather than a jsonb column type,
// since no jsonb column exists anywhere else in this schema.
export const broadcastTargetRoleEnum = pgEnum('broadcast_target_role', ['STUDENT', 'TEACHER', 'ADMIN']);

export const adminBroadcasts = pgTable('admin_broadcasts', {
  id: uuid('id').primaryKey().defaultRandom(),
  senderId: uuid('sender_id').references(() => users.id).notNull(),
  subject: text('subject').notNull(),
  messageTemplate: text('message_template').notNull(),
  targetRole: broadcastTargetRoleEnum('target_role').notNull(),
  filters: text('filters'), // JSON.stringify({ batchId?, city?, grade?, subject? })
  recipientIds: text('recipient_ids').notNull(), // JSON.stringify(string[])
  recipientCount: integer('recipient_count').notNull(),
  channels: text('channels').notNull(), // JSON.stringify(("IN_APP"|"EMAIL")[]) - a list, not booleans, so "PUSH" is addable later with no migration
  actionUrl: text('action_url'),
  actionHighlightId: text('action_highlight_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Audit Logging System --------------------------------------------------------

export const auditLogActionEnum = pgEnum('audit_log_action', [
  'USER_REGISTERED',
  'BATCH_CREATED',
  'CLASS_CREATED',
  'EXAM_SUBMITTED',
  'SYSTEM_EVENT',
  'USER_SUSPENDED',
  'USER_BANNED',
  'USER_REINSTATED',
  'CLASS_TERMINATED_BY_ADMIN',
  'MAINTENANCE_MODE_TOGGLED',
  'PRELAUNCH_MODE_TOGGLED',
  'PRELAUNCH_USERS_NOTIFIED',
  'BROADCAST_SENT',
  'USER_DELETED',
  'USER_EMAIL_CONFIRMED',
  'FEE_PLAN_CREATED',
  'FEE_PLAN_CANCELLED',
  'FEE_OVERRIDE_GRANTED',
  'PAYROLL_RUN_CREATED',
  'PAYROLL_RUN_FINALIZED',
  'PAYSLIP_PAID'
]);

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  action: auditLogActionEnum('action').notNull(),
  message: text('message').notNull(),
  metadata: text('metadata'), // JSON string for extra config
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }), // Who performed the action
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Preference-Based Enrollment System ---------------------------------------------------

// --- Dynamic dropdown option lists (subject/grade/board/language) -----------------
// Replaces hardcoded per-frontend arrays. Searchable + admin-extendable (find-or-create
// on save); public GET so unauthenticated forms (landing) can populate their dropdowns.

export const subjectOptions = pgTable('subject_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gradeOptions = pgTable('grade_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const boardOptions = pgTable('board_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const languageOptions = pgTable('language_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Teacher application's highest qualification, e.g. "B.Ed", "M.Sc." - admin-curated,
// same find-or-create pattern as subject/grade/board/language (see optionsControllers.ts).
export const degreeOptions = pgTable('degree_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Demo-booking / teacher-availability time bands, e.g. "6 - 9 pm" - was a hardcoded
// array in landingOptions.ts, now admin-manageable like every other option list.
export const timeSlotOptions = pgTable('time_slot_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Instruction medium for a teacher application, e.g. "English medium" - distinct from
// `language` (spoken/course language) even though both are simple name lists.
export const mediumOptions = pgTable('medium_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Teacher application's primary grade band, e.g. "Grades 6-8" - distinct from the
// single-grade `grade` options used for student demo booking.
export const gradeRangeOptions = pgTable('grade_range_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Site content (landing/about/contact/footer, admin-managed) --------------------
// Was hardcoded const arrays inside landing's client components - moved to DB so
// admin can edit copy/images without a redeploy. Public read via GET /site-content
// (scheduling-service), admin CRUD via /admin/site-content/*.

export const testimonials = pgTable('testimonials', {
  id: uuid('id').primaryKey().defaultRandom(),
  quote: text('quote').notNull(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  rating: integer('rating').default(5).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const teamMembers = pgTable('team_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  bio: text('bio'),
  imageUrl: text('image_url'),
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// platform is a fixed icon key (facebook/instagram/x/linkedin/youtube) resolved to
// a Tabler icon via an allowlist map in the frontend - never stored/executed as code.
export const socialLinks = pgTable('social_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  platform: text('platform').notNull(),
  label: text('label').notNull(),
  href: text('href').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// icon is a fixed key (e.g. "IconUsersGroup") resolved via the same kind of
// frontend allowlist as socialLinks.platform.
export const aboutValues = pgTable('about_values', {
  id: uuid('id').primaryKey().defaultRandom(),
  icon: text('icon').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aboutCommitments = pgTable('about_commitments', {
  id: uuid('id').primaryKey().defaultRandom(),
  text: text('text').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Admin-managed FAQ list for landing's public /faq page - one row per
// question, same "one row per item" convention as testimonials/aboutValues
// above (not folded into landingSections' generic payload despite that
// table's own comment mentioning FAQ items, since a dedicated table gets
// per-item add/edit/delete/reorder through the existing generic
// /admin/site-content/:type CRUD for free, whereas a single landingSections
// row holding a JSON array would need bespoke array-editing UI instead).
export const faqs = pgTable('faqs', {
  id: uuid('id').primaryKey().defaultRandom(),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  category: text('category'),
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Fixed-id singleton, same convention as recommendationSettings/platformSettings
// below - one row holding every misc scalar field for contact/about-hero/map.
export const siteSettings = pgTable('site_settings', {
  id: text('id').primaryKey().default('default'),
  missionBadge: text('mission_badge'),
  missionTitle: text('mission_title'),
  missionDescription: text('mission_description'),
  contactEmail: text('contact_email'),
  contactResponseTime: text('contact_response_time'),
  officeAddress: text('office_address'),
  officeLat: doublePrecision('office_lat'),
  officeLng: doublePrecision('office_lng'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

// Generic admin-editable content block for every other landing section that
// doesn't warrant its own bespoke table (hero copy, stats banners, facility
// bullets, timeline milestones, pedagogy pillars, FAQ items, programs/persona
// copy, etc). One row = one section on one page. `payload` shape is
// section-specific (single object or array of items) and interpreted only by
// that section's frontend component + admin editor - never executed as code.
// `page` + `sectionKey` is a stable pair the frontend fetches by; `isVisible`
// lets admin hide a whole section without deleting its content.
export const landingSections = pgTable('landing_sections', {
  id: uuid('id').primaryKey().defaultRandom(),
  page: text('page').notNull(),
  sectionKey: text('section_key').notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  payload: jsonb('payload').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
}, (table) => ({
  pageSectionUnique: unique('landing_sections_page_section_unique').on(table.page, table.sectionKey),
}));

// Public lead-capture from landing's /contact form. Deliberately not the old
// supportTickets shape (removed as cruft, see CLAUDE.md "Removal pass 2") -
// this is a simple inbox, not a ticket queue: no priority/assignment/category,
// just a status flag admin flips after reading.
export const contactSubmissionStatusEnum = pgEnum('contact_submission_status', ['NEW', 'READ']);

export const contactSubmissions = pgTable('contact_submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  subject: text('subject'),
  message: text('message').notNull(),
  extraAnswers: jsonb('extra_answers'), // admin-defined extra fields (CMS `formdef/contact`)
  status: contactSubmissionStatusEnum('status').default('NEW').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Public-site content lists (Results / Gallery / Blog) -----------------------------
// Same shape convention as testimonials/teamMembers: sortOrder + isVisible,
// admin CRUD through the generic /admin/site-content/:type endpoints, images
// stored as a storage object path and signed on read.
export const resultEntries = pgTable('result_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentName: text('student_name').notNull(),
  exam: text('exam').notNull(), // e.g. "CBSE Class XII Board"
  score: text('score').notNull().default(''), // free text: "98.4%", "AIR 12", "497/500"
  rankLabel: text('rank_label'), // optional: "School topper", "AIR 3"
  year: text('year').notNull().default(''),
  imageUrl: text('image_url'),
  quote: text('quote'),
  sortOrder: integer('sort_order').notNull().default(0),
  isVisible: boolean('is_visible').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const galleryItems = pgTable('gallery_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  imageUrl: text('image_url').notNull(),
  caption: text('caption'),
  category: text('category'),
  sortOrder: integer('sort_order').notNull().default(0),
  isVisible: boolean('is_visible').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const blogPosts = pgTable('blog_posts', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  coverUrl: text('cover_url'),
  excerpt: text('excerpt'),
  body: text('body').notNull().default(''), // simple markdown, rendered by landing
  publishedAt: timestamp('published_at').defaultNow().notNull(),
  isPublished: boolean('is_published').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- Cohorts ------------------------------------------------------------------------
// The four fixed admin-managed batch templates (Achiever XI/XII, Pace XI/XII) -
// replaces the old self-serve `bundles` marketplace concept. A cohort is a
// subjects/grade/fee template; each actual running roster is a `batches` row
// with `cohortId` set (a "section" of that cohort - see batches.sectionName
// below). recordingModeEnum/whiteboardModeEnum are declared near
// classStatusEnum at the top of this file (classes.recordingMode needs them
// before this point in module-load order).

export const cohorts = pgTable('cohorts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(), // "Achiever XI", "Achiever XII", "Pace XI", "Pace XII"
  grade: text('grade').notNull(), // "XI" | "XII"
  subjects: text('subjects').notNull().default('[]'), // JSON array of subject names
  fee: integer('fee').notNull().default(0), // ₹/month; admin sets the real value via the Cohorts admin page
  description: text('description'),
  // Optional per-subject weekly schedule TEMPLATE (same shape as the old
  // bundles.subjectSchedule) - a prefill convenience only when spinning up a
  // new section; the section's actual schedule always lives independently on
  // batches.availability once created.
  subjectSchedule: text('subject_schedule'), // JSON: Record<subject, Record<day, {enabled, slots}>>, optional
  // Template values a new section inherits at creation, independently
  // editable per-section afterward - same inheritance pattern the old
  // bundles.recordingEnabled/recordingMode/whiteboardMode had.
  recordingEnabled: boolean('recording_enabled').default(true).notNull(),
  recordingExpiryDays: integer('recording_expiry_days').default(28).notNull(),
  recordingMode: recordingModeEnum('recording_mode').default('client').notNull(),
  whiteboardMode: whiteboardModeEnum('whiteboard_mode').default('screenshare').notNull(),
  // Lets admin retire a template (e.g. next academic year's "Achiever XI")
  // without deleting the history of sections created under it.
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Same fixed-id singleton pattern as recommendationSettings above. Read publicly
// (unauthenticated) by every frontend's MaintenanceGate on every page load, so
// it's cached in Redis (services/scheduling-service/src/platformControllers.ts)
// rather than hit on every request.
export const platformSettings = pgTable('platform_settings', {
  id: text('id').primaryKey().default('default'),
  maintenanceMode: boolean('maintenance_mode').default(false).notNull(),
  maintenanceMessage: text('maintenance_message'),
  // Default monthly teacher payout rate (₹) - batches.teacherPaymentRate
  // overrides this per batch when set. See the "Teacher payments" section
  // near the bottom of this file.
  teacherPaymentDefaultRate: integer('teacher_payment_default_rate').default(3000).notNull(),
  // Referral rewards (₹). Student reward = fee deduction, teacher reward =
  // payroll bonus. 0 disables. With requires_payment the reward is only earned
  // once the referred student's first fee payment lands, not on enrolment.
  referralStudentReward: integer('referral_student_reward').default(0).notNull(),
  referralTeacherBonus: integer('referral_teacher_bonus').default(0).notNull(),
  referralRequiresPayment: boolean('referral_requires_payment').default(true).notNull(),
  whatsappEnabled: boolean('whatsapp_enabled').default(false).notNull(),
  whatsappCategories: jsonb('whatsapp_categories').$type<string[]>(), // null = every category except chat
  faceAttendanceEnabled: boolean('face_attendance_enabled').default(false).notNull(),
  // One-time public self-serve registration fee (₹), distinct from the
  // per-cohort fee ledger - see studentRegistrations below. Paid before
  // batch selection, via its own Razorpay order.
  registrationFeeAmount: integer('registration_fee_amount').default(500).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

// ── Email / GoTrue mailer settings ────────────────────────────────────────
// Singleton (id='default'). Mirrors every GoTrue SMTP/mailer env var that
// the admin may want to toggle live. The scheduling-service's healthCheckJob
// reads this row and hot-reloads GoTrue's container env via docker restart
// when any value changes (except smtp_pass which stays in .env.docker).
// NOTE: smtp_pass is intentionally NOT stored here - it lives only in the
// server .env.docker and is never persisted in the application DB.
export const emailSettings = pgTable('email_settings', {
  id: text('id').primaryKey().default('default'),
  // SMTP
  smtpHost: text('smtp_host').default('smtp.gmail.com').notNull(),
  smtpPort: integer('smtp_port').default(465).notNull(),
  smtpUser: text('smtp_user').default('').notNull(),
  smtpSenderEmail: text('smtp_sender_email').default('noreply@srcc.example').notNull(),
  smtpSenderName: text('smtp_sender_name').default('SRCC').notNull(),
  // Mailer flags
  autoConfirm: boolean('auto_confirm').default(true).notNull(),        // GOTRUE_MAILER_AUTOCONFIRM
  enableSignupConfirmation: boolean('enable_signup_confirmation').default(false).notNull(),
  enablePasswordRecovery: boolean('enable_password_recovery').default(true).notNull(),
  enableMagicLink: boolean('enable_magic_link').default(false).notNull(),
  enableEmailChange: boolean('enable_email_change').default(true).notNull(),
  enableInvite: boolean('enable_invite').default(false).notNull(),
  // Custom HTML templates (null = use GoTrue built-in)
  templateConfirm: text('template_confirm'),
  templateRecovery: text('template_recovery'),
  templateMagicLink: text('template_magic_link'),
  templateEmailChange: text('template_email_change'),
  templateInvite: text('template_invite'),
  // Metadata
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

// Per-send email log. Written by the backend whenever it triggers a GoTrue
// admin email action (resend confirmation, invite, password reset for a
// specific user). Purely append-only - never updated, never deleted.
export const emailTypeEnum = pgEnum('email_type', [
  'signup_confirmation',
  'password_recovery',
  'magic_link',
  'email_change',
  'invite',
]);

export const emailLogs = pgTable('email_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: emailTypeEnum('type').notNull(),
  recipientUserId: uuid('recipient_user_id').references(() => users.id, { onDelete: 'set null' }),
  recipientEmail: text('recipient_email').notNull(),
  triggeredBy: uuid('triggered_by').references(() => users.id, { onDelete: 'set null' }), // null = system
  status: text('status').default('sent').notNull(), // 'sent' | 'failed'
  errorMessage: text('error_message'),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
});

// Time-series uptime log written by the healthCheckJob cron (every 5 min), one
// row per (target, check). serviceName is plain text rather than an enum so a
// new frontend/service can be monitored without a migration.
export const serviceHealthChecks = pgTable('service_health_checks', {
  id: uuid('id').primaryKey().defaultRandom(),
  serviceName: text('service_name').notNull(),
  status: text('status').notNull(), // 'up' | 'down'
  responseTimeMs: integer('response_time_ms'),
  checkedAt: timestamp('checked_at').defaultNow().notNull(),
});

// --- Batch System (admin creates batches directly: picks a teacher, a schedule, and
// allocates students in one step - no more "teacher publishes a slot, admin matches
// a request to it" indirection) -----------------------------------------------------

export const batches = pgTable('batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  // Which fixed cohort template (Achiever XI/XII, Pace XI/XII) this batch is a
  // running section of - onDelete restrict so a cohort with live sections
  // can't be deleted out from under them.
  cohortId: uuid('cohort_id').references(() => cohorts.id, { onDelete: 'restrict' }).notNull(),
  // Short label distinguishing parallel sections of the same cohort, e.g.
  // "A"/"B" ("Achiever XI - A" vs "Achiever XI - B") - each section is its
  // own batches row with its own roster/capacity/schedule.
  sectionName: text('section_name').notNull().default(''),
  subject: text('subject').notNull(), // denormalized display value, set from the cohort's subjects at creation
  grade: text('grade').notNull(), // denormalized, set from the cohort's grade at creation
  name: text('name').notNull(), // e.g. "Maths - 10th Grade - Batch 1"
  academicSessionId: uuid('academic_session_id').references(() => academicSessions.id, { onDelete: 'set null' }),
  description: text('description'),
  availability: text('availability').notNull().default('{}'), // Weekly schedule JSON Record<day, {enabled, slots}>
  maxStudents: integer('max_students').notNull().default(15),
  startDate: timestamp('start_date'), // when the admin scheduled this batch to begin
  // Nullable, and null uniformly means "runs indefinitely" - a cohort section
  // has no fixed lifetime; admin sets a real endDate only when they decide to
  // actually end it.
  endDate: timestamp('end_date'),
  // Inherited from the cohort at creation (see cohorts.recordingEnabled above),
  // independently editable per section afterward.
  recordingEnabled: boolean('recording_enabled').default(true).notNull(),
  recordingExpiryDays: integer('recording_expiry_days').default(28).notNull(),
  // The real, independently-editable value (cohorts.recordingMode only pre-fills
  // this at creation - see recordingModeEnum above). Copied onto each classes
  // row at schedule-generation time, same as recordingEnabled.
  recordingMode: recordingModeEnum('recording_mode').default('client').notNull(),
  // Same deal as recordingMode above (cohorts.whiteboardMode only pre-fills
  // this at creation) - independently editable per batch any time, copied
  // onto each classes row at schedule-generation time.
  whiteboardMode: whiteboardModeEnum('whiteboard_mode').default('screenshare').notNull(),
  // Per-batch student device permissions - on by default (normal classroom
  // behavior); admin can restrict any of these per batch at creation or edit
  // time. Enforced server-side in studentJoinRoom's LiveKit grant
  // (canPublishSources), not just hidden client-side, so a student can't
  // just re-enable a disabled source themselves.
  studentCamEnabled: boolean('student_cam_enabled').default(true).notNull(),
  studentMicEnabled: boolean('student_mic_enabled').default(true).notNull(),
  studentScreenshareEnabled: boolean('student_screenshare_enabled').default(true).notNull(),
  // Admin per-batch override of the teacher's monthly payout rate; null
  // falls back to platformSettings.teacherPaymentDefaultRate - see the
  // "Teacher payments" section near the bottom of this file.
  teacherPaymentRate: integer('teacher_payment_rate'),
  // Soft delete - "deleting" a batch from admin never actually removes the
  // row (or its classes/timetables/payments, which used to cascade-hard-delete
  // and take payment history down with them). It just flips this flag so
  // every normal listing (schedule, dashboards, admin's default view) hides
  // it, while admin can still see + undelete it from a dedicated filter.
  isDeleted: boolean('is_deleted').default(false).notNull(),
  deletedAt: timestamp('deleted_at'),
  isEvaluation: boolean('is_evaluation').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const batchStudents = pgTable('batch_students', {
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.batchId, table.studentId] }),
}));

// Course/batch-level moderation actions a teacher can take against one of
// their own students - deliberately scoped to a single batch, never
// platform-wide (a platform-wide ban is a separate admin-only power, see the
// student-management tab). Every row is an audit trail entry regardless of
// type; only MUTE_COURSE_N_DAYS/BAN_COURSE are actually enforced going
// forward (checked in studentJoinRoom) - MUTE_TEMP/KICK_SESSION are
// in-the-moment live actions recorded here for admin visibility, not
// join-time gates.
export const courseRestrictionTypeEnum = pgEnum('course_restriction_type', ['MUTE_TEMP', 'KICK_SESSION', 'MUTE_COURSE_N_DAYS', 'BAN_COURSE']);

export const courseRestrictions = pgTable('course_restrictions', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  type: courseRestrictionTypeEnum('type').notNull(),
  issuedByTeacherId: uuid('issued_by_teacher_id').references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason'),
  expiresAt: timestamp('expires_at'), // set for MUTE_COURSE_N_DAYS; null for BAN_COURSE (indefinite) and the two session-scoped types
  active: boolean('active').default(true).notNull(),
  revokedBy: uuid('revoked_by').references(() => users.id, { onDelete: 'set null' }), // admin override
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Payments ---------------------------------------------------------------------
// One row per (batch, student). Per-cohort fee-ledger/collection design is a
// separate later task (not built yet) - this table's current shape just
// records a confirmed payment; razorpayOrderId here is actually the Payment
// Link's reference/id, razorpayPaymentId is the real Razorpay payment id from
// the callback.
// (paymentStatusEnum itself is declared up near studentRegistrations/
// counsellingBookings, which need it earlier in module-evaluation order -
// see the comment there. Declared once, used in both places.)

export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  amount: integer('amount').notNull(), // ₹, total owed for this batch (not per-hour) - already net of any promo discount
  status: paymentStatusEnum('status').default('pending').notNull(),
  razorpayOrderId: text('razorpay_order_id'),
  razorpayPaymentId: text('razorpay_payment_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  paidAt: timestamp('paid_at'),
}, (table) => ({
  uniqueBatchStudent: unique().on(table.batchId, table.studentId),
}));

// --- Fee plans / EMI ----------------------------------------------------------------
// Real per-cohort fee ledger. A student gets one feePlan per batch enrollment (full
// payment = 1 installment, EMI = N installments). Independent of the old `payments`
// table above (kept as-is, still used by the registration-fee flow).

export const feePlanTypeEnum = pgEnum('fee_plan_type', ['FULL', 'EMI']);
export const feePlanStatusEnum = pgEnum('fee_plan_status', ['ACTIVE', 'COMPLETED', 'CANCELLED']);
export const feeInstallmentStatusEnum = pgEnum('fee_installment_status', [
  'PENDING', // not yet due, order not issued
  'DUE',     // order issued, awaiting payment
  'PAID',
  'OVERDUE', // past due date, still within grace period
  'BLOCKED', // past grace period, unpaid - drives feeAccessGuard
]);

export const feePlans = pgTable('fee_plans', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  totalAmount: integer('total_amount').notNull(), // ₹, sum of all installments
  planType: feePlanTypeEnum('plan_type'), // null until the student picks Full/EMI in their fees tab
  installmentCount: integer('installment_count').notNull().default(1), // admin-set EMI month count offered; irrelevant until planType='EMI' is chosen
  status: feePlanStatusEnum('status').default('ACTIVE').notNull(),
  overrideUntil: timestamp('override_until'), // admin grace override - cron won't (re)block while in the future
  createdAt: timestamp('created_at').defaultNow().notNull(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
}, (table) => ({
  // At most one ACTIVE plan per (batch, student) - feeAccessGuard.ts takes
  // the first ACTIVE row it finds, so more than one would make block-status
  // nondeterministic. COMPLETED/CANCELLED plans are unaffected, a batch can
  // have any number of those.
  oneActivePlanPerBatchStudent: uniqueIndex('fee_plans_one_active_per_batch_student')
    .on(table.batchId, table.studentId).where(sql`${table.status} = 'ACTIVE'`),
}));

export const feeInstallments = pgTable('fee_installments', {
  id: uuid('id').primaryKey().defaultRandom(),
  feePlanId: uuid('fee_plan_id').references(() => feePlans.id, { onDelete: 'cascade' }).notNull(),
  installmentNumber: integer('installment_number').notNull(), // 1-indexed
  amount: integer('amount').notNull(), // ₹, last installment absorbs any rounding remainder
  dueDate: timestamp('due_date').notNull(),
  status: feeInstallmentStatusEnum('status').default('PENDING').notNull(),
  razorpayOrderId: text('razorpay_order_id'),
  razorpayPaymentId: text('razorpay_payment_id'),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  uniquePlanInstallment: unique().on(table.feePlanId, table.installmentNumber),
}));

// --- Promo codes --------------------------------------------------------------------
// Admin-managed discount codes for the course-selection checkout. Percent codes scale
// cleanly across a multi-bundle cart (same % off each item nets the same % off the
// total); flat codes are capped at the cart total so they can never discount below ₹0.

export const discountTypeEnum = pgEnum('discount_type', ['percent', 'flat']);

export const promoCodes = pgTable('promo_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(), // stored uppercase, matched case-insensitively
  discountType: discountTypeEnum('discount_type').notNull(),
  discountValue: integer('discount_value').notNull(), // percent: 1-100, flat: ₹
  active: boolean('active').default(true).notNull(),
  maxUses: integer('max_uses'), // null = unlimited
  usedCount: integer('used_count').default(0).notNull(),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classNotes = pgTable('class_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  fileName: text('file_name').notNull(),
  fileUrl: text('file_url').notNull(),
  fileType: text('file_type'),
  // Optional tag into the class's batch topic/chapter list (see `topics`
  // above) - lets the student-facing Resources page group uploaded files by
  // topic instead of a flat per-class list. Nullable: existing/untagged notes
  // simply render under an "Uncategorized" group, no backfill needed.
  topicId: uuid('topic_id').references(() => topics.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const classNotesRelations = relations(classNotes, ({ one }) => ({
  class: one(classes, {
    fields: [classNotes.classId],
    references: [classes.id],
  }),
  teacher: one(users, {
    fields: [classNotes.teacherId],
    references: [users.id],
  }),
}));

// One homework assignment per scheduled class (mirrors classNotes' shape -
// classId-scoped, teacher-owned). filePath is the private-bucket object path
// (signed on read, never stored/returned as a raw URL - same discipline as
// storageUrl.ts's other private-bucket fields), not required (a teacher may
// assign homework with just a text description).
export const homeworkAssignments = pgTable('homework_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  description: text('description'),
  fileName: text('file_name'),
  filePath: text('file_path'),
  fileType: text('file_type'),
  dueAt: timestamp('due_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// One row per student per assignment - the unique constraint is the actual
// enforcement of "no reupload once submitted" (app-level checks race with a
// double-click/double-tab submit; this is the real backstop), mirroring how
// pollSubmissions enforces one-answer-per-poll.
export const homeworkSubmissions = pgTable('homework_submissions', {
  id: uuid('id').primaryKey().defaultRandom(),
  homeworkId: uuid('homework_id').references(() => homeworkAssignments.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  fileName: text('file_name').notNull(),
  filePath: text('file_path').notNull(),
  fileType: text('file_type'),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  score: integer('score'),
  feedback: text('feedback'),
  gradedAt: timestamp('graded_at'),
}, (t) => ({
  oneSubmissionPerStudent: unique().on(t.homeworkId, t.studentId),
}));

export const homeworkAssignmentsRelations = relations(homeworkAssignments, ({ one, many }) => ({
  class: one(classes, {
    fields: [homeworkAssignments.classId],
    references: [classes.id],
  }),
  teacher: one(users, {
    fields: [homeworkAssignments.teacherId],
    references: [users.id],
  }),
  submissions: many(homeworkSubmissions),
}));

export const homeworkSubmissionsRelations = relations(homeworkSubmissions, ({ one }) => ({
  homework: one(homeworkAssignments, {
    fields: [homeworkSubmissions.homeworkId],
    references: [homeworkAssignments.id],
  }),
  student: one(users, {
    fields: [homeworkSubmissions.studentId],
    references: [users.id],
  }),
}));

// ── Teacher payments (Razorpay payout) ───────────────────────────────────
// batches.teacherPaymentRate (below) is a nullable per-batch admin override;
// falls back to platformSettings.teacherPaymentDefaultRate (default ₹3000/mo)
// when null. Every batch is a real cohort section, so every batch is
// eligible - recurring per-(batch, teacher, period) model, see
// teacherPayoutEligibility.ts.

// Payouts are manual, not a Razorpay integration - an admin transfers the
// money themselves (bank/UPI, outside this app) and attaches a screenshot
// as proof. Raw account number/IFSC/VPA are stored here (unlike the old
// Razorpay-backed design, which only ever kept a masked display string)
// because the admin genuinely needs the real details to know where to send
// the money; `maskedDetail` remains the only thing shown to anyone other
// than the paying admin.
export const teacherPayoutMethodEnum = pgEnum('teacher_payout_method', ['bank', 'vpa']);

export const teacherPayoutDetails = pgTable('teacher_payout_details', {
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  accountHolderName: text('account_holder_name').notNull(),
  payoutMethod: teacherPayoutMethodEnum('payout_method').notNull(),
  maskedDetail: text('masked_detail').notNull(), // "Bank •••• 4321" or a UPI VPA (not itself highly sensitive)
  accountNumber: text('account_number'), // bank method only
  ifsc: text('ifsc'), // bank method only
  vpa: text('vpa'), // vpa method only
  bankName: text('bank_name'),
  branchName: text('branch_name'),
  accountType: text('account_type'), // 'savings' | 'current'
  panNumber: text('pan_number'),
  // Nullable despite setTeacherPayoutDetails always requiring/writing them -
  // real rows already exist from the old Razorpay-backed version of this
  // table (which never stored these at all, only sent them to Razorpay), so
  // a NOT NULL here would break the push against that existing data.
  email: text('email'),
  contact: text('contact'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const teacherPaymentStatusEnum = pgEnum('teacher_payment_status', ['requested', 'approved', 'paid', 'rejected', 'failed']);

export const teacherPayments = pgTable('teacher_payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  // Plain column, not a real FK (matches classes.batchId/timetables.batchId
  // elsewhere) - set to null rather than cascading away if the batch is
  // later deleted, since this is a financial record that must survive that.
  batchId: uuid('batch_id'),
  batchName: text('batch_name').notNull(), // denormalized snapshot - survives batch deletion
  // Canonical dedupe/eligibility key, calendar month, e.g. "2026-09" - one row
  // per (batchId, teacherId, period), upserted across request/reject/retry
  // cycles rather than inserted fresh each time (see uniqueBatchTeacherPeriod
  // below). Cohort batches run indefinitely, so a teacher is paid per elapsed
  // month, not once ever per batch.
  period: text('period').notNull(),
  periodStart: timestamp('period_start').notNull(), // first instant of that period's month, IST-aligned
  periodEnd: timestamp('period_end').notNull(), // last instant of that period's month
  classesCompleted: integer('classes_completed').notNull(), // this teacher's COMPLETED classes in [periodStart, periodEnd], snapshotted at request time
  requestedAmount: integer('requested_amount').notNull(), // ₹, the batch's rate at request time
  approvedAmount: integer('approved_amount'), // admin can edit before paying; falls back to requestedAmount if never edited
  adminNotes: text('admin_notes'),
  status: teacherPaymentStatusEnum('status').default('requested').notNull(),
  // Storage path (never a raw URL - see storageUrl.ts) to the screenshot/
  // receipt an admin attaches as proof of the manual transfer.
  proofUrl: text('proof_url'),
  // The bank/UPI transaction reference from the actual transfer - required
  // input alongside the proof screenshot when marking a payment paid (see
  // payAdminTeacherPayment). Records paid before this existed were backfilled
  // with a random placeholder (see the one-off migration) rather than left
  // null, so every paid row has something to show on its invoice.
  transactionId: text('transaction_id'),
  rejectionReason: text('rejection_reason'),
  requestedAt: timestamp('requested_at').defaultNow().notNull(),
  decidedAt: timestamp('decided_at'), // approved/rejected/failed timestamp
  decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
  paidAt: timestamp('paid_at'),
}, (table) => ({
  uniqueBatchTeacherPeriod: unique().on(table.batchId, table.teacherId, table.period),
}));

// ── Payroll (locked 2026-09-25, supersedes the request/approve/reject cycle above) ──
// Admin generates one payroll run per calendar month for all teachers. A
// teacher is either SALARIED (fixed monthly base) or PER_CLASS (COMPLETED
// classes x the batch's per-class rate: batches.teacherPaymentRate falling
// back to platformSettings.teacherPaymentDefaultRate - both now mean "per
// completed class", not the old flat-per-batch-month amount). Admin-entered
// BONUS/INCENTIVE/DEDUCTION line items apply on top of either. Payouts stay
// manual (bank/UPI + txn id + proof screenshot), no gateway. `teacher_payments`
// is kept read-only as legacy history (plus settling any in-flight rows) -
// never dropped, it's financial records.

export const teacherPayTypeEnum = pgEnum('teacher_pay_type', ['SALARIED', 'PER_CLASS', 'PERCENTAGE', 'SESSION']);
export const payrollRunStatusEnum = pgEnum('payroll_run_status', ['DRAFT', 'FINALIZED']);
export const payslipStatusEnum = pgEnum('payslip_status', ['DRAFT', 'FINALIZED', 'PAID']);
export const payslipLineTypeEnum = pgEnum('payslip_line_type', ['BONUS', 'INCENTIVE', 'DEDUCTION']);

// One row per teacher; a teacher with no row is treated as PER_CLASS, no base.
export const teacherPayProfiles = pgTable('teacher_pay_profiles', {
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  payType: teacherPayTypeEnum('pay_type').default('PER_CLASS').notNull(),
  baseSalary: integer('base_salary').default(0).notNull(), // ₹/month for SALARIED, ₹ for the whole academic session for SESSION
  sharePercent: integer('share_percent').default(0).notNull(), // 1-100, only used when payType = PERCENTAGE
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

export const payrollRuns = pgTable('payroll_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  period: text('period').notNull().unique(), // "YYYY-MM" (IST calendar month), or "session:<id>"
  // Set on a session run, which pays only teachers on the SESSION pay type. Month runs skip them.
  sessionId: uuid('session_id').references((): AnyPgColumn => academicSessions.id, { onDelete: 'restrict' }),
  label: text('label'), // session name, kept as it was when the run was made
  periodStart: timestamp('period_start').notNull(),
  periodEnd: timestamp('period_end').notNull(),
  status: payrollRunStatusEnum('status').default('DRAFT').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  finalizedAt: timestamp('finalized_at'),
  finalizedBy: uuid('finalized_by').references(() => users.id, { onDelete: 'set null' }),
});

export type PayslipClassBreakdownEntry = { batchId: string | null; batchName: string; classes: number; rate: number; amount: number };

export const payslips = pgTable('payslips', {
  id: uuid('id').primaryKey().defaultRandom(),
  runId: uuid('run_id').references(() => payrollRuns.id, { onDelete: 'cascade' }).notNull(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  // Snapshots taken at generate/recompute time so later profile/rate edits
  // never silently rewrite a payslip that's already been issued.
  payType: teacherPayTypeEnum('pay_type').notNull(),
  baseSalary: integer('base_salary').default(0).notNull(),
  sharePercent: integer('share_percent').default(0).notNull(),
  classesCompleted: integer('classes_completed').default(0).notNull(),
  classBreakdown: jsonb('class_breakdown').$type<PayslipClassBreakdownEntry[]>().default([]).notNull(),
  earningsAmount: integer('earnings_amount').default(0).notNull(), // baseSalary (SALARIED) or sum of class amounts (PER_CLASS)
  bonusTotal: integer('bonus_total').default(0).notNull(),
  incentiveTotal: integer('incentive_total').default(0).notNull(),
  deductionTotal: integer('deduction_total').default(0).notNull(),
  grossAmount: integer('gross_amount').default(0).notNull(), // earnings + bonus + incentive
  netAmount: integer('net_amount').default(0).notNull(), // gross - deductions
  status: payslipStatusEnum('status').default('DRAFT').notNull(),
  transactionId: text('transaction_id'),
  proofUrl: text('proof_url'), // storage path, never a raw URL (see storageUrl.ts)
  paidNotes: text('paid_notes'),
  paidAt: timestamp('paid_at'),
  paidBy: uuid('paid_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  uniqueRunTeacher: unique().on(table.runId, table.teacherId),
  teacherIdx: index('payslips_teacher_idx').on(table.teacherId),
}));

export const payslipLineItems = pgTable('payslip_line_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  payslipId: uuid('payslip_id').references(() => payslips.id, { onDelete: 'cascade' }).notNull(),
  type: payslipLineTypeEnum('type').notNull(),
  label: text('label').notNull(),
  amount: integer('amount').notNull(), // always positive ₹; the type decides whether it adds or subtracts
  reason: text('reason'),
  // Set on system-generated lines ("referral:<id>", "leave:<id>", "substitute")
  // - these are rebuilt on every recompute, admin-entered lines (null) never are.
  sourceKey: text('source_key'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  uniqueSource: unique().on(table.payslipId, table.sourceKey),
}));

// --- Student Feedback (per-class/teacher rating) -----------------------------------
// Locked scope (CLAUDE.md "Student dashboard"): student rates a specific
// class/teacher after it happens, admin sees aggregated ratings per teacher -
// not a generic suggestion box. One row per (classId, studentId).

export const classFeedback = pgTable('class_feedback', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  batchId: uuid('batch_id'), // denormalized, plain column like batches.batchId elsewhere - survives batch deletion
  clarityRating: integer('clarity_rating').notNull(), // 1-5
  paceRating: integer('pace_rating').notNull(),
  doubtResolutionRating: integer('doubt_resolution_rating').notNull(),
  engagementRating: integer('engagement_rating').notNull(),
  comment: text('comment'),
  isAnonymous: boolean('is_anonymous').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  uniqueClassStudent: unique().on(table.classId, table.studentId),
}));

// --- Referrals ----------------------------------------------------------------------
// Rewards added 2026-12-24 (user request, supersedes the earlier "tracking
// only" scope): PENDING -> ENROLLED (account created) -> reward EARNED (first
// fee paid) -> APPLIED (fee credit used, or payslip finalized).

export const referralStatusEnum = pgEnum('referral_status', ['PENDING', 'ENROLLED', 'EXPIRED']);

export const referralRewardStatusEnum = pgEnum('referral_reward_status', ['NONE', 'PENDING', 'EARNED', 'APPLIED']);

export const referrals = pgTable('referrals', {
  id: uuid('id').primaryKey().defaultRandom(),
  referrerId: uuid('referrer_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  referredName: text('referred_name').notNull(),
  referredEmail: text('referred_email').notNull(),
  referredPhone: text('referred_phone'),
  // Set once the referred contact actually creates an account (matched by
  // email at signup time) - null until then.
  referredUserId: uuid('referred_user_id').references(() => users.id, { onDelete: 'set null' }),
  status: referralStatusEnum('status').default('PENDING').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  enrolledAt: timestamp('enrolled_at'),
  referrerRole: text('referrer_role').default('STUDENT').notNull(), // 'STUDENT' | 'TEACHER'
  rewardAmount: integer('reward_amount').default(0).notNull(), // snapshot at enrolment
  rewardStatus: referralRewardStatusEnum('reward_status').default('NONE').notNull(),
  rewardAppliedAt: timestamp('reward_applied_at'),
}, (table) => ({
  // One referral can convert a given account once - the backstop against two
  // referrers both being paid for the same student.
  oneReferralPerUser: uniqueIndex('referrals_one_per_referred_user').on(table.referredUserId).where(sql`${table.referredUserId} is not null`),
}));

// --- Certificates -------------------------------------------------------------------
// Both manual admin-issued and auto-triggered by criteria (batch completion,
// attendance/score threshold). Exact trigger criteria is CLAUDE.md-flagged
// OPEN; implemented here as a simple, editable rule the admin sets per
// certificate template (not a hardcoded formula) so it isn't a dead end.

export const certificateTriggerEnum = pgEnum('certificate_trigger', ['MANUAL', 'BATCH_COMPLETION', 'ATTENDANCE_THRESHOLD', 'SCORE_THRESHOLD']);

// --- Document Template Engine -------------------------------------------------------
// Shared canvas-based template engine: a background image + positioned
// text/image/QR fields bound to data keys (e.g. {{studentName}}), rendered
// server-side to a PNG per-issuance. Certificates is the first consumer; the
// enum already covers ID cards/payslips/offer letters/library cards so those
// don't need a schema migration when they're built later (see
// docs/deferred-feature-plans.md).
export const documentTemplateTypeEnum = pgEnum('document_template_type', ['CERTIFICATE', 'ID_CARD', 'PAYSLIP', 'OFFER_LETTER', 'LIBRARY_CARD']);

export const documentTemplates = pgTable('document_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: documentTemplateTypeEnum('type').default('CERTIFICATE').notNull(),
  name: text('name').notNull(),
  backgroundImagePath: text('background_image_path').notNull(), // storage path, signed on read
  canvasJson: jsonb('canvas_json').notNull(), // fabric.js canvas.toJSON() + our field-binding metadata
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const certificates = pgTable('certificates', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  batchId: uuid('batch_id'), // plain column - survives batch deletion, denormalized name kept below
  batchName: text('batch_name'),
  title: text('title').notNull(),
  description: text('description'),
  trigger: certificateTriggerEnum('trigger').default('MANUAL').notNull(),
  issuedBy: uuid('issued_by').references(() => users.id, { onDelete: 'set null' }), // null for auto-triggered
  templateId: uuid('template_id').references(() => documentTemplates.id, { onDelete: 'set null' }),
  verificationCode: text('verification_code').unique(), // short random public-lookup code, see /verify/:code
  filePath: text('file_path'), // storage path to the rendered PNG, signed on read like everything else
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
});

// Per-batch auto-issue rule an admin configures once; a cron/manual sweep
// evaluates it (see certificateControllers.ts) rather than firing inline on
// every attendance/score write, keeping the trigger logic in one place.
export const certificateRules = pgTable('certificate_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  trigger: certificateTriggerEnum('trigger').notNull(),
  thresholdPercent: integer('threshold_percent'), // attendance % or score % depending on trigger
  title: text('title').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Library (physical books only - explicitly not merged with digital Courses) ----

export const libraryBooks = pgTable('library_books', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  author: text('author'),
  isbn: text('isbn'),
  category: text('category'),
  totalCopies: integer('total_copies').default(1).notNull(),
  availableCopies: integer('available_copies').default(1).notNull(),
  coverImagePath: text('cover_image_path'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bookIssueStatusEnum = pgEnum('book_issue_status', ['ISSUED', 'RETURNED', 'OVERDUE']);

export const bookIssues = pgTable('book_issues', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookId: uuid('book_id').references(() => libraryBooks.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  issuedBy: uuid('issued_by').references(() => users.id, { onDelete: 'set null' }),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
  dueAt: timestamp('due_at').notNull(),
  returnedAt: timestamp('returned_at'),
  status: bookIssueStatusEnum('status').default('ISSUED').notNull(),
  fineAmount: integer('fine_amount').default(0).notNull(),
});

// Student-initiated "please issue me this book" ask - a record-keeping queue
// for admin, not a digital fulfillment flow (physical book handoff still
// happens in person at the desk). Approving a request creates the real
// bookIssues row via the same issueBookAdmin path circulation already uses.
export const bookRequestStatusEnum = pgEnum('book_request_status', ['PENDING', 'APPROVED', 'REJECTED']);

export const bookRequests = pgTable('book_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookId: uuid('book_id').references(() => libraryBooks.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  requestedAt: timestamp('requested_at').defaultNow().notNull(),
  status: bookRequestStatusEnum('status').default('PENDING').notNull(),
  resolvedBy: uuid('resolved_by').references(() => users.id, { onDelete: 'set null' }),
  resolvedAt: timestamp('resolved_at'),
  issueId: uuid('issue_id').references(() => bookIssues.id, { onDelete: 'set null' }),
});

// --- Batch Change Request (full redesign against the current cohort/section model) -

export const batchChangeStatusEnum = pgEnum('batch_change_status', ['PENDING', 'APPROVED', 'REJECTED']);

export const batchChangeRequests = pgTable('batch_change_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  currentBatchId: uuid('current_batch_id').references(() => batches.id, { onDelete: 'set null' }).notNull(),
  targetBatchId: uuid('target_batch_id').references(() => batches.id, { onDelete: 'set null' }).notNull(),
  reason: text('reason').notNull(),
  attachmentPath: text('attachment_path'),
  status: batchChangeStatusEnum('status').default('PENDING').notNull(),
  reviewNote: text('review_note'),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Courses (Course -> Module -> Episode, pre-recorded content) --------------------
// Locked scope (CLAUDE.md "LMS spec reconciliation"): a Course is always tied
// to exactly one batch, created by an approved teacher or admin, hidden from
// students until admin explicitly publishes it. Live-class-recording-derived
// courses are OUT of scope for this pass (flagged in docs/stitch-ui-checklist.md
// as a follow-up, not silently skipped) - this table only covers
// manually-authored Course->Module->Episode content. Episode video is a direct
// signed-URL upload with no transcode/thumbnail pipeline yet (that pipeline is
// explicitly flagged in CLAUDE.md as "needs its own design pass, ask before
// building if unclear" - raw playback via signed URL ships now, transcode is a
// separate follow-up).

export const courseOwnerTypeEnum = pgEnum('course_owner_type', ['TEACHER', 'ADMIN']);
export const coursePublishStatusEnum = pgEnum('course_publish_status', ['DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED']);

export const courses = pgTable('courses', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }).notNull(),
  ownerType: courseOwnerTypeEnum('owner_type').default('TEACHER').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  coverImagePath: text('cover_image_path'),
  status: coursePublishStatusEnum('status').default('DRAFT').notNull(),
  reviewNote: text('review_note'),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const courseModules = pgTable('course_modules', {
  id: uuid('id').primaryKey().defaultRandom(),
  courseId: uuid('course_id').references(() => courses.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const courseEpisodes = pgTable('course_episodes', {
  id: uuid('id').primaryKey().defaultRandom(),
  moduleId: uuid('module_id').references(() => courseModules.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  description: text('description'),
  videoPath: text('video_path').notNull(),
  durationSeconds: integer('duration_seconds'),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Academic sessions ----------------------------------------------------------------
// A teaching year ("2026-27"). Batches belong to one; the copy endpoint clones a
// year's batches/syllabus/plans into the next.

export const academicSessions = pgTable('academic_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  isCurrent: boolean('is_current').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  oneCurrent: uniqueIndex('academic_sessions_one_current').on(table.isCurrent).where(sql`${table.isCurrent} = true`),
}));

export const studentProfiles = pgTable('student_profiles', {
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  admissionSeq: serial('admission_seq').notNull().unique(), // shown as ADM-00042
  dateOfBirth: date('date_of_birth'),
  bloodGroup: text('blood_group'),
  schoolName: text('school_name'),
  courseName: text('course_name'),
  academicSessionId: uuid('academic_session_id').references(() => academicSessions.id, { onDelete: 'set null' }),
  address: text('address'),
  city: text('city'),
  pincode: text('pincode'),
  fatherName: text('father_name'),
  fatherPhone: text('father_phone'),
  fatherEmail: text('father_email'),
  fatherOccupation: text('father_occupation'),
  motherName: text('mother_name'),
  motherPhone: text('mother_phone'),
  motherEmail: text('mother_email'),
  motherOccupation: text('mother_occupation'),
  emergencyContactName: text('emergency_contact_name'),
  emergencyContactPhone: text('emergency_contact_phone'),
  referredByName: text('referred_by_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- Fee deductions -------------------------------------------------------------------
// A credit reduces what a student owes. `remaining` is what has not yet been set
// off against a fee plan; every set-off is recorded in fee_credit_applications.

export const feeCredits = pgTable('fee_credits', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  amount: integer('amount').notNull(),
  remaining: integer('remaining').notNull(),
  source: text('source').notNull(), // 'REFERRAL' | 'CONCESSION'
  reason: text('reason').notNull(),
  referralId: uuid('referral_id').references(() => referrals.id, { onDelete: 'set null' }).unique(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const feeCreditApplications = pgTable('fee_credit_applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  creditId: uuid('credit_id').references(() => feeCredits.id, { onDelete: 'cascade' }).notNull(),
  feePlanId: uuid('fee_plan_id').references(() => feePlans.id, { onDelete: 'cascade' }).notNull(),
  installmentId: uuid('installment_id').references(() => feeInstallments.id, { onDelete: 'set null' }),
  amount: integer('amount').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Receipts -------------------------------------------------------------------------

export const receipts = pgTable('receipts', {
  id: uuid('id').primaryKey().defaultRandom(),
  seq: serial('seq').notNull().unique(), // shown as RCPT-000123
  kind: text('kind').notNull(), // 'FEE' | 'STUDY_ROOM'
  refId: uuid('ref_id').notNull(), // fee_installments.id / study_bookings.id
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'set null' }),
  payerName: text('payer_name').notNull(),
  description: text('description').notNull(),
  amount: integer('amount').notNull(),
  paymentMode: text('payment_mode').notNull(), // 'ONLINE' | 'CASH' | 'UPI' | 'CARD' | 'CHEQUE' | 'BANK_TRANSFER'
  reference: text('reference'),
  issuedBy: uuid('issued_by').references(() => users.id, { onDelete: 'set null' }),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
}, (table) => ({
  oneReceiptPerPayment: unique().on(table.kind, table.refId),
}));

// --- Front-desk documents ---------------------------------------------------------------
// The text is composed on the server from the records and frozen here, so a reprint
// always matches what was handed over. Issued documents are cancelled, never deleted.

export type OfficeDocumentContent = { title: string; paragraphs: string[]; rows: [string, string][] };

export const officeDocuments = pgTable('office_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  seq: serial('seq').notNull().unique(), // shown as DOC-00012
  kind: text('kind').notNull(), // see DOCUMENT_KINDS in officeDocumentControllers.ts
  personId: uuid('person_id').references(() => users.id, { onDelete: 'set null' }), // null = visitor
  personName: text('person_name').notNull(),
  content: jsonb('content').$type<OfficeDocumentContent>().notNull(),
  issuedBy: uuid('issued_by').references(() => users.id, { onDelete: 'set null' }),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
  cancelledAt: timestamp('cancelled_at'),
  cancelReason: text('cancel_reason'),
});

// Which optional emails a person wants. A missing row or key means the default in
// shared/emailPreferences.ts.
export const emailPreferences = pgTable('email_preferences', {
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  choices: jsonb('choices').$type<Record<string, boolean>>().default({}).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- Teacher leave, substitution and make-up classes -----------------------------------

export const teacherLeaveStatusEnum = pgEnum('teacher_leave_status', ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']);

export const teacherLeaves = pgTable('teacher_leaves', {
  id: uuid('id').primaryKey().defaultRandom(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  reason: text('reason').notNull(),
  status: teacherLeaveStatusEnum('status').default('PENDING').notNull(),
  // Decided by admin on approval. Unpaid days become a payslip deduction for salaried teachers.
  isPaid: boolean('is_paid').default(true).notNull(),
  reviewNote: text('review_note'),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Audit trail of who actually takes / took a class. classes.teacherId is updated
// at the same time, so per-class pay follows the teacher who really taught it.
export const classAdjustments = pgTable('class_adjustments', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  leaveId: uuid('leave_id').references(() => teacherLeaves.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(), // 'SUBSTITUTE' | 'MAKEUP'
  originalTeacherId: uuid('original_teacher_id').references(() => users.id, { onDelete: 'set null' }),
  substituteTeacherId: uuid('substitute_teacher_id').references(() => users.id, { onDelete: 'set null' }),
  previousStart: timestamp('previous_start').notNull(),
  newStart: timestamp('new_start').notNull(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Teaching planner and work log ------------------------------------------------------

export const teachingPlanScopeEnum = pgEnum('teaching_plan_scope', ['YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY']);
export const teachingPlanStatusEnum = pgEnum('teaching_plan_status', ['PLANNED', 'IN_PROGRESS', 'DONE']);

export const teachingPlans = pgTable('teaching_plans', {
  id: uuid('id').primaryKey().defaultRandom(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  scope: teachingPlanScopeEnum('scope').notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  title: text('title').notNull(),
  details: text('details'),
  status: teachingPlanStatusEnum('status').default('PLANNED').notNull(),
  completionNote: text('completion_note'),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  teacherDateIdx: index('teaching_plans_teacher_date_idx').on(table.teacherId, table.startDate),
}));

// --- Study room (reading room seats, separate from the book library) ---------------------

export const studySeats = pgTable('study_seats', {
  id: uuid('id').primaryKey().defaultRandom(),
  seatNumber: text('seat_number').notNull().unique(),
  zone: text('zone'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studySlots = pgTable('study_slots', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(), // "Morning"
  startTime: text('start_time').notNull(), // "HH:MM"
  endTime: text('end_time').notNull(),
  monthlyFee: integer('monthly_fee').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studyBookings = pgTable('study_bookings', {
  id: uuid('id').primaryKey().defaultRandom(),
  seatId: uuid('seat_id').references(() => studySeats.id, { onDelete: 'restrict' }).notNull(),
  slotId: uuid('slot_id').references(() => studySlots.id, { onDelete: 'restrict' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'set null' }), // null = outside member
  memberName: text('member_name').notNull(),
  memberPhone: text('member_phone'),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  feeAmount: integer('fee_amount').notNull(), // snapshot
  status: text('status').default('ACTIVE').notNull(), // 'ACTIVE' | 'CANCELLED' | 'REQUESTED' (asked by a student, holds no seat) | 'DECLINED'
  paidAt: timestamp('paid_at'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  seatDatesIdx: index('study_bookings_seat_dates_idx').on(table.seatId, table.startDate, table.endDate),
}));

// --- Public site: promotions, videos, partner links ---------------------------------------
// Same generic CRUD as the other site-content lists.

export const siteAds = pgTable('site_ads', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  description: text('description'),
  imageUrl: text('image_url'),
  linkUrl: text('link_url'),
  linkLabel: text('link_label'),
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteVideos = pgTable('site_videos', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  description: text('description'),
  videoUrl: text('video_url').notNull(),
  category: text('category'), // "Podcast", "Lecture"...
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteLinks = pgTable('site_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  label: text('label').notNull(),
  url: text('url').notNull(),
  description: text('description'),
  sortOrder: integer('sort_order').default(0).notNull(),
  isVisible: boolean('is_visible').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- WhatsApp (Meta Cloud API) ---------------------------------------------------------
// Meta requires opt-in before a business messages someone, so nobody is sent
// anything without a row here with optedIn = true.
export const whatsappContacts = pgTable('whatsapp_contacts', {
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  phone: text('phone').notNull(), // 10-digit Indian mobile
  optedIn: boolean('opted_in').default(false).notNull(),
  source: text('source').notNull(), // 'SELF' | 'OFFICE' | 'WHATSAPP' (replied STOP/START)
  recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({ phoneIdx: index('whatsapp_contacts_phone_idx').on(table.phone) }));

export const whatsappMessages = pgTable('whatsapp_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  direction: text('direction').default('OUT').notNull(), // 'OUT' | 'IN'
  phone: text('phone').notNull(),
  type: text('type').notNull(), // notification type, e.g. 'DOUBT_UPDATED'
  title: text('title').notNull(),
  body: text('body').notNull(),
  status: text('status').default('QUEUED').notNull(), // QUEUED | SENDING | SENT | DELIVERED | READ | FAILED | RECEIVED
  waMessageId: text('wa_message_id').unique(), // also makes Meta's repeated webhooks harmless
  attempts: integer('attempts').default(0).notNull(),
  error: text('error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({ statusIdx: index('whatsapp_messages_status_idx').on(table.status, table.updatedAt) }));

// --- Face attendance -------------------------------------------------------------------
// Encrypted number lists, never photos. A row can only exist with recorded
// guardian consent; deleting the row is how consent is withdrawn.
export const faceProfiles = pgTable('face_profiles', {
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  encryptedTemplates: text('encrypted_templates').notNull(),
  consentName: text('consent_name').notNull(),
  consentRelation: text('consent_relation').notNull(),
  consentAt: timestamp('consent_at').defaultNow().notNull(),
  recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
});

// --- Timetable generator ---------------------------------------------------------------
export const rooms = pgTable('rooms', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  capacity: integer('capacity').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Office workspace (2026-12): enquiries, staff, expenses, calendar, notices, tasks, ideas ---
// One row per person who asked about joining. Website forms land here by themselves.
export const leads = pgTable('leads', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  email: text('email'),
  grade: text('grade'),
  interest: text('interest'),
  source: text('source').notNull(), // LEAD_SOURCES in leadControllers.ts
  stage: text('stage').default('NEW').notNull(), // LEAD_STAGES in leadControllers.ts
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
  followUpOn: date('follow_up_on'),
  lostReason: text('lost_reason'),
  contactSubmissionId: uuid('contact_submission_id').references(() => contactSubmissions.id, { onDelete: 'set null' }).unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({ stageIdx: index('leads_stage_idx').on(table.stage, table.createdAt), followIdx: index('leads_follow_up_idx').on(table.followUpOn) }));

export const leadNotes = pgTable('lead_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'cascade' }).notNull(),
  body: text('body').notNull(),
  authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ leadIdx: index('lead_notes_lead_idx').on(table.leadId) }));

// Office staff are records only: they have no login.
export const staffMembers = pgTable('staff_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  jobTitle: text('job_title').notNull(),
  department: text('department'),
  phone: text('phone'),
  email: text('email'),
  joinedOn: date('joined_on'),
  leftOn: date('left_on'),
  monthlySalary: integer('monthly_salary'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const expenses = pgTable('expenses', {
  id: uuid('id').primaryKey().defaultRandom(),
  spentOn: date('spent_on').notNull(),
  category: text('category').notNull(), // EXPENSE_CATEGORIES in financeControllers.ts
  description: text('description').notNull(),
  amount: integer('amount').notNull(),
  paymentMode: text('payment_mode').notNull(),
  paidTo: text('paid_to'),
  reference: text('reference'),
  recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ dateIdx: index('expenses_spent_on_idx').on(table.spentOn) }));

export const calendarEvents = pgTable('calendar_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  kind: text('kind').notNull(), // 'HOLIDAY' | 'EVENT' | 'EXAM' | 'MEETING'
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  audience: text('audience').default('ALL').notNull(), // 'ALL' | 'TEACHERS' | 'STUDENTS'
  details: text('details'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ startIdx: index('calendar_events_start_idx').on(table.startDate) }));

export const notices = pgTable('notices', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  audience: text('audience').default('ALL').notNull(),
  pinned: boolean('pinned').default(false).notNull(),
  expiresOn: date('expires_on'), // last day it is shown; null = until deleted
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const officeTasks = pgTable('office_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  details: text('details'),
  status: text('status').default('TODO').notNull(), // 'TODO' | 'DOING' | 'DONE'
  priority: text('priority').default('NORMAL').notNull(), // 'HIGH' | 'NORMAL' | 'LOW'
  dueOn: date('due_on'),
  assigneeId: uuid('assignee_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ assigneeIdx: index('office_tasks_assignee_idx').on(table.assigneeId, table.status) }));

// Ideas from everyone who uses the product. A released idea with a note is a "What's new" entry.
export const ideas = pgTable('ideas', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  details: text('details'),
  area: text('area').notNull(), // IDEA_AREAS in productControllers.ts
  status: text('status').default('NEW').notNull(), // 'NEW' | 'PLANNED' | 'BUILDING' | 'RELEASED' | 'DECLINED'
  reply: text('reply'),
  targetMonth: text('target_month'), // 'YYYY-MM', shown on the roadmap
  releaseNote: text('release_note'),
  releasedAt: timestamp('released_at'),
  authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ statusIdx: index('ideas_status_idx').on(table.status) }));

export const ideaVotes = pgTable('idea_votes', {
  ideaId: uuid('idea_id').references(() => ideas.id, { onDelete: 'cascade' }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ pk: primaryKey({ columns: [table.ideaId, table.userId] }) }));

// --- Almira: each staff member's private file cupboard -------------------------------------
export const almiraItems = pgTable('almira_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  parentId: uuid('parent_id').references((): AnyPgColumn => almiraItems.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // 'FOLDER' | 'FILE' | 'LINK'
  name: text('name').notNull(),
  path: text('path').unique(), // storage path, files only. Never returned to a browser.
  mime: text('mime'),
  size: integer('size').default(0).notNull(), // bytes, read from storage and never taken from the browser
  url: text('url'), // links only
  note: text('note'),
  starred: boolean('starred').default(false).notNull(),
  expiresOn: date('expires_on'),
  remindedFor: text('reminded_for'), // '<expiry date>:<days before>', so each reminder goes out once
  // Set only on the item that was put in the bin. What is inside it is hidden through its parent.
  trashedAt: timestamp('trashed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({ ownerIdx: index('almira_items_owner_idx').on(table.ownerId, table.parentId), parentIdx: index('almira_items_parent_idx').on(table.parentId) }));

// Sharing a folder shares everything inside it, now and later.
export const almiraShares = pgTable('almira_shares', {
  id: uuid('id').primaryKey().defaultRandom(),
  itemId: uuid('item_id').references(() => almiraItems.id, { onDelete: 'cascade' }).notNull(),
  target: text('target').notNull(), // 'PERSON' | 'BATCH' | 'TEACHERS' | 'OFFICE'
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ itemIdx: index('almira_shares_item_idx').on(table.itemId), userIdx: index('almira_shares_user_idx').on(table.userId), batchIdx: index('almira_shares_batch_idx').on(table.batchId) }));

// "Please send me your PAN card": the office asks, the teacher answers with a file from their Almira.
export const almiraRequests = pgTable('almira_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  askedBy: uuid('asked_by').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  personId: uuid('person_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  note: text('note'),
  dueOn: date('due_on'),
  itemId: uuid('item_id').references(() => almiraItems.id, { onDelete: 'set null' }),
  status: text('status').default('OPEN').notNull(), // 'OPEN' | 'SENT' | 'DONE'
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ personIdx: index('almira_requests_person_idx').on(table.personId, table.status) }));

// A student's own study list, with the minutes spent on each entry.
export const studyTasks = pgTable('study_tasks', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  title: text('title').notNull(),
  subject: text('subject'),
  studyOn: date('study_on').notNull(),
  targetMinutes: integer('target_minutes').notNull(),
  spentMinutes: integer('spent_minutes').default(0).notNull(),
  doneAt: timestamp('done_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({ studentIdx: index('study_tasks_student_idx').on(table.studentId, table.studyOn) }));

// Reception's visitor book.
export const visitors = pgTable('visitors', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  purpose: text('purpose').notNull(), // VISIT_PURPOSES in visitorControllers.ts
  toMeet: text('to_meet'),
  note: text('note'),
  arrivedAt: timestamp('arrived_at').defaultNow().notNull(),
  leftAt: timestamp('left_at'),
  recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
}, (table) => ({ arrivedIdx: index('visitors_arrived_idx').on(table.arrivedAt) }));
