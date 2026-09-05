import { pgTable, uuid, text, timestamp, integer, pgEnum, primaryKey, bigint, boolean, unique, doublePrecision, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

export const classStatusEnum = pgEnum('class_status', ['PENDING', 'APPROVED', 'ACTIVE', 'COMPLETED']);
// 'livekit' = LiveKit Cloud per-track egress (server-side, unlimited participants,
// counts against the account's egress-minute quota). 'client' = the teacher's own
// browser captures every participant's tracks via MediaRecorder and uploads them
// directly to S3 — zero LiveKit egress cost, but capture only exists inside the
// teacher's open tab. Defined here (not next to bundles/batches further down)
// because classes.recordingMode below references it, and pgEnum consts aren't
// hoisted — declaring it after first use throws a TDZ ReferenceError at module load.
export const recordingModeEnum = pgEnum('recording_mode', ['livekit', 'client']);
// 'whiteboard' = today's behavior: teacher's Excalidraw strokes live-sync to
// students over a LiveKit data-channel + get relayed/persisted through
// chat-webhook-service's ws-handler for history/replay. 'screenshare' = the
// teacher's whiteboard is only ever shown to students via a real LiveKit
// screenshare track (no data-channel sync, no whiteboard_events writes for
// that class) — same pipeline a teacher sharing slides already uses. Declared
// here (not next to bundles/batches further down) for the same pgEnum
// hoisting reason as recordingModeEnum above.
export const whiteboardModeEnum = pgEnum('whiteboard_mode', ['whiteboard', 'screenshare']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  // Not .unique() directly — see emailUniqueWhenActive below. A soft-deleted
  // user keeps this row (data/FK integrity) but their email gets moved to
  // emailAtDeletion and this column rewritten to a freed placeholder, so the
  // original address can be reused by a brand-new signup immediately.
  email: text('email').notNull(),
  // Platform-wide moderation (admin-only, distinct from Phase 8's course/batch-level
  // teacher-initiated restrictions in course_restrictions) — a banned/suspended user
  // is blocked at authMiddleware.verifyToken(), before any request reaches a service.
  isBanned: boolean('is_banned').default(false).notNull(),
  suspendedUntil: timestamp('suspended_until'),
  statusReason: text('status_reason'),
  statusChangedBy: uuid('status_changed_by'),
  statusChangedAt: timestamp('status_changed_at'),
  // Soft-delete: set by admin "Delete" action (ModerationMenu). GoTrue identity is
  // hard-deleted at the same time (frees the email at the auth layer too, kills
  // login instantly), but this row survives — recordings/classes/chat/exams etc
  // still reference users.id, and classes.teacherId is onDelete:'restrict' so a
  // real row delete would fail anyway once a teacher has taught a class.
  deletedAt: timestamp('deleted_at'),
  deletedBy: uuid('deleted_by'),
  // Original address, preserved for support/audit lookup once `email` above has
  // been overwritten with a freed placeholder.
  emailAtDeletion: text('email_at_deletion'),
  // Mirrors Supabase auth.users.email_confirmed_at (source of truth, checked live on
  // every request in authMiddleware.verifyTokenRaw) — this column is a read cache for
  // admin listing/filtering only, opportunistically synced to true the first time a
  // confirmed user is seen. Never itself the gate that lets a request through.
  emailVerified: boolean('email_verified').default(false).notNull(),
  // Public Supabase Storage URL — set via the same signed-upload-URL flow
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

export const parentStudentLink = pgTable('parent_student_link', {
  parentId: uuid('parent_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  relationship: text('relationship'), // e.g. "Mother", "Father", "Guardian" — set by admin at link time
}, (table) => ({
  pk: primaryKey({ columns: [table.parentId, table.studentId] }),
}));

// Self-serve parent↔child connect flow (the "Parental Control" QR on the student's
// own profile) — distinct from the admin-curated parentStudentLink above, which this
// table's `complete` step ultimately writes into. One row per student: generated once,
// non-revocable from the student side, and the token stops being shown/usable the
// instant a parent consumes it (consumedAt set) — a fresh row is never issued for the
// same student again outside of manual admin intervention.
export const parentConnectTokens = pgTable('parent_connect_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull().unique(),
  token: text('token').notNull().unique(), // opaque random hex, embedded in the QR/URL
  createdAt: timestamp('created_at').defaultNow().notNull(),
  consumedAt: timestamp('consumed_at'),
  consumedByParentId: uuid('consumed_by_parent_id').references(() => users.id, { onDelete: 'set null' }),
});

export const students = pgTable('students', {
  id: uuid('id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  phone: text('phone'),
  location: text('location'),
  preferredLanguage: text('preferred_language'),
  // Real per-account flexibility flag, distinct from teacherApplications.flexibleHours
  // (that one lives only on the pre-conversion lead form and never carries over to a
  // real account) — lets admin batch-scheduling warnings soften/skip a schedule
  // conflict when this person has actually said they can accommodate it anyway.
  flexibleHours: boolean('flexible_hours').default(false).notNull(),
  // Replaces the old platform-wide DEMO_TRIAL_LIMIT env var — per-student so an
  // admin can grant one particular student another shot (e.g. their first demo
  // no-showed / had tech issues) without raising the limit for everyone.
  demoTrialLimit: integer('demo_trial_limit').default(5).notNull(),
});

export const teachers = pgTable('teachers', {
  id: uuid('id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  phone: text('phone'),
  location: text('location'),
  preferredLanguage: text('preferred_language'),
  qualification: text('qualification'),
  yearsExperience: integer('years_experience'),
  subjectsTaught: text('subjects_taught'), // JSON string array, e.g. '["Physics","Mathematics"]'
  bio: text('bio'),
  verified: boolean('verified').default(false).notNull(),
  flexibleHours: boolean('flexible_hours').default(false).notNull(),
});

export const parents = pgTable('parents', {
  id: uuid('id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  phone: text('phone'),
  location: text('location'),
  preferredLanguage: text('preferred_language'),
});

export const admins = pgTable('admins', {
  id: uuid('id').references(() => users.id, { onDelete: 'cascade' }).primaryKey(),
  department: text('department'),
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
  // generateBatchSchedule) — the actual enforcement point: track-publish
  // recording start (chat-webhook-service webhook.ts) and the manual
  // "sync recording" endpoint both check THIS column, not the batch/bundle,
  // so a later bundle/batch policy edit never silently changes a class that
  // already happened or is already scheduled.
  recordingEnabled: boolean('recording_enabled').default(true).notNull(),
  recordingExpiryDays: integer('recording_expiry_days').default(28).notNull(),
  // Copied from the owning batch at schedule-generation time, same as
  // recordingEnabled above, then frozen — this is what the recording code
  // actually reads to decide LiveKit egress vs. client-side capture.
  recordingMode: recordingModeEnum('recording_mode').default('client').notNull(),
  // Copied from the owning batch at schedule-generation time, same as
  // recordingEnabled above — the actual enforcement point both classroom join
  // endpoints read to decide the teacher/student whiteboard UI for this class.
  whiteboardMode: whiteboardModeEnum('whiteboard_mode').default('screenshare').notNull(),
  // Copied from the owning batch at schedule-generation time, same as
  // recordingEnabled above — the actual enforcement point for parentJoinRoom.
  parentsCanJoin: boolean('parents_can_join').default(false).notNull(),
  studentCamEnabled: boolean('student_cam_enabled').default(true).notNull(),
  studentMicEnabled: boolean('student_mic_enabled').default(true).notNull(),
  studentScreenshareEnabled: boolean('student_screenshare_enabled').default(true).notNull(),
  isEvaluation: boolean('is_evaluation').default(false).notNull(),
});

export const classRecordings = pgTable('class_recordings', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  egressId: text('egress_id').unique(),
  identity: text('identity'), // Participant identity or 'composite'
  type: text('type').notNull(), // 'PARTICIPANT', 'TRACK', 'COMPOSITE'
  trackType: text('track_type'), // 'camera' | 'microphone' | 'screen' | 'screen_audio'
  url: text('url').notNull(),
  // The track's real publish time (when track_published fired) — used for
  // "when did this person's camera/mic turn on" display, NOT frame-accurate
  // playback sync: a track can sit queued for a long time waiting for a free
  // egress slot (see recording-service's EGRESS_LIMIT), so this can be well
  // before the recorded file's actual frame 0.
  startedAt: bigint('started_at', { mode: 'number' }),
  // The real instant this file's egress actually started recording (Date.now()
  // right after LiveKit accepted startTrackEgress) — the correct anchor for
  // playback-sync math in the replay player, since it's frame 0's real-world
  // timestamp. Null on rows recorded before this column existed; callers must
  // fall back to startedAt for those.
  actualStartedAt: bigint('actual_started_at', { mode: 'number' }),
  endedAt: bigint('ended_at', { mode: 'number' }), // Filled in on egress_ended webhook
  segmentIndex: integer('segment_index').default(0), // 0 = first, 1 = after rejoin, etc.
  // 'livekit' | 'client' | null (rows written before this column existed). Purely
  // a debugging/triage aid — classes.recordingMode is the actual source of truth
  // for which path a class used; this just avoids a join to check it per-row.
  source: text('source'),
  // JSON.stringify'd per-segment stats (currently: audio avgRms/silenceRatioPct
  // from micAudioGraph.ts's analyser tap, client-mode mic tracks only) — a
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

// General-purpose client-side diagnostic stream — video/audio track loss,
// LiveKit room reconnects, the classroom WS relay dropping, uncaught JS
// errors, and anything else worth capturing at the moment it actually
// happens client-side. Exists so a real incident (a student's video
// freezing, audio cutting out) can be diagnosed by querying this table
// instead of reconstructing it after the fact from CloudWatch/LiveKit
// webhooks/DB state, which is slow and often incomplete (many client-only
// failure modes — e.g. a track muted locally, a WS closing without a
// clean webhook — never touch the backend at all otherwise).
export const clientDiagnostics = pgTable('client_diagnostics', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  participantIdentity: text('participant_identity'), // e.g. "abc-def-123-teacher"; null for pre-join/non-classroom errors
  // 'TRACK_MUTED' | 'TRACK_UNMUTED' | 'TRACK_SUBSCRIPTION_FAILED' |
  // 'ROOM_RECONNECTING' | 'ROOM_RECONNECTED' | 'ROOM_DISCONNECTED' |
  // 'CONNECTION_QUALITY_POOR' | 'CONNECTION_QUALITY_RECOVERED' |
  // 'WS_RELAY_CLOSED' | 'WS_RELAY_RECONNECTED' | 'RECORDING_ERROR' |
  // 'JS_ERROR' | 'UNHANDLED_REJECTION' — open-ended on purpose, same
  // reasoning as recordingIncidents.incidentType and serviceHealthChecks.
  eventType: text('event_type').notNull(),
  severity: text('severity').notNull(), // 'info' | 'warning' | 'error'
  message: text('message'),
  metadata: text('metadata'), // JSON, shape varies per eventType
  // The client's own Date.now() at the moment of the event, not when the
  // server received it — during exactly the network trouble this table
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
// the exact same debounced (8s) join/leave signal — a user can have multiple
// rows per class if they reconnect (rejoins open a new row).
export const classParticipantSessions = pgTable('class_participant_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  role: text('role'), // 'teacher' | 'student' — from the LiveKit identity suffix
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
  submittedAt: bigint('submitted_at', { mode: 'number' }), // set when status flips to SUBMITTED — lets the result view show real "time taken"
  strikes: integer('strikes').default(0).notNull(),
  // Absolute deadline stamped once at startExam time (startedAt + exam.durationMinutes,
  // capped by exam.endTime) — the server checks THIS on every request instead of trusting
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
  // forward) filters by class_id and ranges over timestamp — this table had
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
  // startedAt + durationSeconds*1000 — the actual server-enforced submission deadline,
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
  isCorrect: boolean('is_correct').notNull(), // binary — post fuzzy-threshold for SUBJECTIVE, ranking never uses a continuous score
  similarityScore: integer('similarity_score'), // 0-100, SUBJECTIVE only — silent debug/transparency column, not surfaced in UI
  submittedAt: bigint('submitted_at', { mode: 'number' }).notNull(),
  timeTakenMs: integer('time_taken_ms').notNull(), // precomputed submittedAt - poll.startedAt, so ranking never recomputes it at read time
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  // DB-level backstop for "one submission per user per poll" — belt-and-suspenders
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

// One row per registered device (a user can have several — phone + tablet, or a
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
// Compose-time record only — per-recipient delivery/read-state lives in the
// individual `notifications` rows created for each recipient at send time.
// filters/recipientIds/channels follow this file's existing `text` + JSON.stringify
// convention (see `notifications.metadata` above) rather than a jsonb column type,
// since no jsonb column exists anywhere else in this schema.
export const broadcastTargetRoleEnum = pgEnum('broadcast_target_role', ['STUDENT', 'TEACHER', 'PARENT', 'ADMIN']);

export const adminBroadcasts = pgTable('admin_broadcasts', {
  id: uuid('id').primaryKey().defaultRandom(),
  senderId: uuid('sender_id').references(() => users.id).notNull(),
  subject: text('subject').notNull(),
  messageTemplate: text('message_template').notNull(),
  targetRole: broadcastTargetRoleEnum('target_role').notNull(),
  filters: text('filters'), // JSON.stringify({ batchId?, city?, grade?, subject? })
  recipientIds: text('recipient_ids').notNull(), // JSON.stringify(string[])
  recipientCount: integer('recipient_count').notNull(),
  channels: text('channels').notNull(), // JSON.stringify(("IN_APP"|"EMAIL")[]) — a list, not booleans, so "PUSH" is addable later with no migration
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
  'BROADCAST_SENT'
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

// Teacher application's highest qualification, e.g. "B.Ed", "M.Sc." — admin-curated,
// same find-or-create pattern as subject/grade/board/language (see optionsControllers.ts).
export const degreeOptions = pgTable('degree_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Demo-booking / teacher-availability time bands, e.g. "6 - 9 pm" — was a hardcoded
// array in landingOptions.ts, now admin-manageable like every other option list.
export const timeSlotOptions = pgTable('time_slot_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Instruction medium for a teacher application, e.g. "English medium" — distinct from
// `language` (spoken/course language) even though both are simple name lists.
export const mediumOptions = pgTable('medium_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Teacher application's primary grade band, e.g. "Grades 6-8" — distinct from the
// single-grade `grade` options used for student demo booking.
export const gradeRangeOptions = pgTable('grade_range_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Site content (landing/about/contact/footer, admin-managed) --------------------
// Was hardcoded const arrays inside landing's client components — moved to DB so
// admin can edit copy/images without a redeploy. Public read via GET /site-content
// (scheduling-service), admin CRUD via /admin/site-content/*.

export const testimonials = pgTable('testimonials', {
  id: uuid('id').primaryKey().defaultRandom(),
  quote: text('quote').notNull(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  rating: integer('rating').default(5).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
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
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// platform is a fixed icon key (facebook/instagram/x/linkedin/youtube) resolved to
// a Tabler icon via an allowlist map in the frontend — never stored/executed as code.
export const socialLinks = pgTable('social_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  platform: text('platform').notNull(),
  label: text('label').notNull(),
  href: text('href').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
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
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aboutCommitments = pgTable('about_commitments', {
  id: uuid('id').primaryKey().defaultRandom(),
  text: text('text').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Fixed-id singleton, same convention as recommendationSettings/platformSettings
// below — one row holding every misc scalar field for contact/about-hero/map.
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

// --- Bundles ------------------------------------------------------------------------
// Admin-defined pricing packages: a set of subjects/grades/boards/languages sold
// together at one flat monthly price (replaces the old per grade+subject hourly
// pricing_catalog — a bundle can cover a single subject or several at once).

export const bundleTypeEnum = pgEnum('bundle_type', ['individual', 'combo', 'full', 'language']);
export const bundleDiscountTypeEnum = pgEnum('bundle_discount_type', ['percent', 'flat']);
// recordingModeEnum is declared near classStatusEnum at the top of this file
// (classes.recordingMode needs it before this point in module-load order).

export const bundles = pgTable('bundles', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  subjects: text('subjects').notNull().default('[]'), // JSON array of subject names
  grades: text('grades').notNull().default('[]'), // JSON array of grade names
  boards: text('boards').default('[]'), // JSON array, optional
  languages: text('languages').default('[]'), // JSON array, optional
  monthlyPrice: integer('monthly_price').notNull(),
  bundleType: bundleTypeEnum('bundle_type').default('combo').notNull(),
  isFeatured: boolean('is_featured').default(false).notNull(), // admin-curated "Recommended for You" pick per grade
  subjectSchedule: text('subject_schedule'), // JSON: Record<subject, Record<day, {enabled, slots}>>, optional
  listPrice: integer('list_price'), // pre-discount "strike-through" price, optional — manual override; auto-derived from monthlyPrice when a flat discount is active and this isn't set
  pricingBySize: text('pricing_by_size'), // JSON: {solo?, duo?, squad?}, falls back to monthlyPrice when absent
  // Admin-set promotional discount, applied on top of monthlyPrice/pricingBySize at
  // read time (see bundleControllers.applyBundleDiscount) — the single source of
  // truth for "this bundle is on sale" used by both the display price and the real
  // Razorpay checkout amount, so they can never disagree.
  discountType: bundleDiscountTypeEnum('discount_type'),
  discountValue: integer('discount_value'), // percent: 1-100, flat: ₹ amount
  // Recording policy every batch created from this bundle inherits at creation
  // time (copied onto batches.recordingEnabled/recordingExpiryDays, then again
  // onto each classes row as its schedule is generated) — not read live from
  // here at record/cleanup time, so changing a bundle's policy only affects
  // batches created after the change, never retroactively.
  recordingEnabled: boolean('recording_enabled').default(true).notNull(),
  recordingExpiryDays: integer('recording_expiry_days').default(28).notNull(),
  // Template value forwarded to batches.recordingMode at batch-creation time only
  // — see recordingModeEnum above. Editing this later never touches an
  // already-created batch.
  recordingMode: recordingModeEnum('recording_mode').default('client').notNull(),
  // Template value forwarded to batches.whiteboardMode at batch-creation time
  // only, same as recordingMode above — see whiteboardModeEnum above.
  whiteboardMode: whiteboardModeEnum('whiteboard_mode').default('screenshare').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Single-row admin-tunable weights/thresholds for buildFlexValueRecommendations
// (course-selection's "Recommended for You" scoring) — a fixed-id singleton
// rather than a generic key-value settings table, since these fields are the
// entire, fully-typed shape of the one thing they configure.
export const recommendationSettings = pgTable('recommendation_settings', {
  id: text('id').primaryKey().default('default'),
  valueMultiplierWeight: integer('value_multiplier_weight').default(40).notNull(),
  coverageWeight: integer('coverage_weight').default(40).notNull(),
  bonusSubjectWeight: integer('bonus_subject_weight').default(10).notNull(),
  maxBonusSubjectsCounted: integer('max_bonus_subjects_counted').default(4).notNull(),
  maxRecommendations: integer('max_recommendations').default(3).notNull(),
  enableVirtualPacks: boolean('enable_virtual_packs').default(true).notNull(),
  maxVirtualBonusSubjects: integer('max_virtual_bonus_subjects').default(2).notNull(),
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
  prelaunchMode: boolean('prelaunch_mode').default(false).notNull(),
  prelaunchUrl: text('prelaunch_url'),
  // Independent of the web flags above on purpose — the mobile apps (student/
  // parent/teacher) gate on THESE, not maintenanceMode/prelaunchMode, so an
  // admin debugging the web frontends can flip those without also knocking
  // the apps into maintenance/prelaunch, and vice versa.
  appsMaintenanceMode: boolean('apps_maintenance_mode').default(false).notNull(),
  appsMaintenanceMessage: text('apps_maintenance_message'),
  appsPrelaunchMode: boolean('apps_prelaunch_mode').default(false).notNull(),
  // Default monthly teacher payout rate (₹) — batches.teacherPaymentRate
  // overrides this per batch when set. See the "Teacher payments" section
  // near the bottom of this file.
  teacherPaymentDefaultRate: integer('teacher_payment_default_rate').default(3000).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
});

// ── Email / GoTrue mailer settings ────────────────────────────────────────
// Singleton (id='default'). Mirrors every GoTrue SMTP/mailer env var that
// the admin may want to toggle live. The scheduling-service's healthCheckJob
// reads this row and hot-reloads GoTrue's container env via docker restart
// when any value changes (except smtp_pass which stays in .env.docker).
// NOTE: smtp_pass is intentionally NOT stored here — it lives only in the
// server .env.docker and is never persisted in the application DB.
export const emailSettings = pgTable('email_settings', {
  id: text('id').primaryKey().default('default'),
  // SMTP
  smtpHost: text('smtp_host').default('smtp.gmail.com').notNull(),
  smtpPort: integer('smtp_port').default(465).notNull(),
  smtpUser: text('smtp_user').default('').notNull(),
  smtpSenderEmail: text('smtp_sender_email').default('noreply@flextudy.in').notNull(),
  smtpSenderName: text('smtp_sender_name').default('Flextudy').notNull(),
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
// specific user). Purely append-only — never updated, never deleted.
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

// Pre-launch waitlist signups, collected from the separate frontends/prelaunch
// site while platformSettings.prelaunchMode is on.
export const prelaunchSignups = pgTable('prelaunch_signups', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  parentName: text('parent_name').notNull(),
  studentName: text('student_name').notNull(),
  studentClass: text('student_class').notNull(),
  phone: text('phone').notNull(),
  city: text('city').notNull(),
  board: text('board').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  notifiedAt: timestamp('notified_at'), // set once the "notify all" bulk-email action includes them
});

export const batchSizePreferenceEnum = pgEnum('batch_size_preference', ['solo', 'duo', 'squad']);

export const studentPreferences = pgTable('student_preferences', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull().unique(),
  grade: text('grade').notNull(),
  boardPreferred: text('board_preferred'),
  languagePreferred: text('language_preferred'),
  officialName: text('official_name'),
  officialPhone: text('official_phone'),
  notes: text('notes'),
  gender: text('gender'),
  city: text('city'),
  parentName: text('parent_name'),
  parentPhone: text('parent_phone'),
  batchSizePreference: batchSizePreferenceEnum('batch_size_preference').default('solo').notNull(),
  demoTimeSlot: text('demo_time_slot'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Each row = one subject slot the student wants tutoring for (can duplicate subjects at different times)
export const studentSubjectSlots = pgTable('student_subject_slots', {
  id: uuid('id').primaryKey().defaultRandom(),
  preferenceId: uuid('preference_id').references(() => studentPreferences.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  grade: text('grade').notNull().default('10th Grade'), // Support multiple grades per student
  subject: text('subject').notNull(),
  availability: text('availability').notNull().default('{}'), // JSON Record<day, {enabled, from, to}>
  pricePerHour: integer('price_per_hour').notNull().default(500), // ₹ per hour
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const requestStatusEnum = pgEnum('request_status', ['pending', 'assigned', 'no_match']);
export const requestTypeEnum = pgEnum('request_type', ['demo', 'batch']);

// Each row is one explicit ask a student made (raised via the "Request Demo +" /
// "Request Full Batch" actions on `learn`, or the initial Book-a-Demo signup on
// `landing`) — a student can have many of these over time. Subjects/grade/board are
// snapshotted per-request rather than read from studentSubjectSlots, because that
// table is keyed 1:1 to the student's single studentPreferences row and can't
// represent "this specific ask was for these specific subjects".
export const studentRequests = pgTable('student_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  preferenceId: uuid('preference_id').references(() => studentPreferences.id, { onDelete: 'cascade' }).notNull(),
  status: requestStatusEnum('status').default('pending').notNull(),
  requestType: requestTypeEnum('request_type').default('demo').notNull(),
  grade: text('grade').notNull().default(''),
  boardPreferred: text('board_preferred'),
  subjects: text('subjects').notNull().default('[]'), // JSON array of subject names
  demoTimeSlot: text('demo_time_slot'), // only meaningful for requestType='demo'
  notes: text('notes'),
  // Both only meaningful for requestType='batch' purchase requests — remembers the
  // specific bundle/size this purchase was for, independent of studentPreferences'
  // mutable profile default (a student can buy different bundles/sizes over time).
  bundleId: uuid('bundle_id').references(() => bundles.id, { onDelete: 'set null' }),
  batchSizePreference: batchSizePreferenceEnum('purchase_batch_size'),
  assignedBatchId: uuid('assigned_batch_id').references(() => batches.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const batchChangeStatusEnum = pgEnum('batch_change_status', ['pending', 'approved', 'rejected']);

// A student asking to move to a different batch size (solo/duo/squad) for a
// subject they're already enrolled in — distinct from `studentRequests`
// (which is "give me a new demo" or "sell me a bundle"), since this is about
// an existing enrollment, not a new one. `batchId` is best-effort (resolved
// from the student's current enrollment for that subject at request time) —
// nullable since a student could ask for a subject they're not currently
// batched in, which is still a valid signal for admin to review.
export const batchChangeRequests = pgTable('batch_change_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'set null' }), // the course being left, explicitly picked by the student
  toBundleId: uuid('to_bundle_id').references(() => bundles.id, { onDelete: 'set null' }), // the course they want to switch to, explicitly picked
  subject: text('subject').notNull(), // denormalized display value derived from toBundleId at request time
  preferredSize: batchSizePreferenceEnum('preferred_size').notNull(),
  reason: text('reason').notNull(),
  status: batchChangeStatusEnum('status').default('pending').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- Batch System (admin creates batches directly: picks a teacher, a schedule, and
// allocates students in one step — no more "teacher publishes a slot, admin matches
// a request to it" indirection) -----------------------------------------------------

export const batches = pgTable('batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  bundleId: uuid('bundle_id').references(() => bundles.id, { onDelete: 'set null' }), // null = free/demo batch, no payment required
  subject: text('subject').notNull(), // denormalized display value: bundle's subjects joined, or the single demo subject
  grade: text('grade').notNull(), // denormalized: bundle's grades joined, or the single demo grade
  name: text('name').notNull(), // e.g. "Maths — 10th Grade — Batch 1"
  description: text('description'),
  availability: text('availability').notNull().default('{}'), // Weekly schedule JSON Record<day, {enabled, slots}>
  monthlyPrice: integer('monthly_price'), // copied from bundle at creation time; null for demo/free batches
  maxStudents: integer('max_students').notNull().default(15),
  startDate: timestamp('start_date'), // when the admin scheduled this batch to begin
  // Admin-set — drives the teacher's withdraw-eligibility countdown
  // (teacherPaymentControllers.getTeacherPaymentEligibility) instead of a
  // flat 30 days from startDate. Existing rows were backfilled to
  // startDate + 30 days at migration time; new batches require it explicitly.
  endDate: timestamp('end_date'),
  // false only for auto-pooled bundle-purchase batches awaiting admin review (see
  // course-selection purchase flow) — every other batch (demo or admin-built full
  // batch) is born approved, since admin building it directly IS the approval step.
  approved: boolean('approved').default(true).notNull(),
  // Copied from the parent bundle at creation (default true/28 for demo/
  // bundleless batches, which have no bundle to inherit from) — see the
  // identical note on bundles.recordingEnabled above.
  recordingEnabled: boolean('recording_enabled').default(true).notNull(),
  recordingExpiryDays: integer('recording_expiry_days').default(28).notNull(),
  // The real, independently-editable value (bundles.recordingMode only pre-fills
  // this at creation — see recordingModeEnum above). Copied onto each classes
  // row at schedule-generation time, same as recordingEnabled.
  recordingMode: recordingModeEnum('recording_mode').default('client').notNull(),
  // Same deal as recordingMode above (bundles.whiteboardMode only pre-fills
  // this at creation) — independently editable per batch any time, copied
  // onto each classes row at schedule-generation time.
  whiteboardMode: whiteboardModeEnum('whiteboard_mode').default('screenshare').notNull(),
  // Off by default — a parent watching live is opt-in per batch, set by admin
  // at creation or edit time (see createManualBatch/editBatch), never inherited
  // from a bundle. Copied onto each classes row the same way recordingEnabled
  // is, at schedule-generation time.
  parentsCanJoin: boolean('parents_can_join').default(false).notNull(),
  // Per-batch student device permissions — on by default (normal classroom
  // behavior); admin can restrict any of these per batch at creation or edit
  // time. Enforced server-side in studentJoinRoom's LiveKit grant
  // (canPublishSources), not just hidden client-side, so a student can't
  // just re-enable a disabled source themselves.
  studentCamEnabled: boolean('student_cam_enabled').default(true).notNull(),
  studentMicEnabled: boolean('student_mic_enabled').default(true).notNull(),
  studentScreenshareEnabled: boolean('student_screenshare_enabled').default(true).notNull(),
  // Admin per-batch override of the teacher's monthly payout rate; null
  // falls back to platformSettings.teacherPaymentDefaultRate. Meaningless
  // (and never surfaced) for demo batches — see the "Teacher payments"
  // section near the bottom of this file for the rest of that system.
  teacherPaymentRate: integer('teacher_payment_rate'),
  // Soft delete — "deleting" a batch from admin never actually removes the
  // row (or its classes/timetables/payments, which used to cascade-hard-delete
  // and take payment history down with them). It just flips this flag so
  // every normal listing (schedule, dashboards, admin's default view) hides
  // it, while admin can still see + undelete it from a dedicated filter.
  isDeleted: boolean('is_deleted').default(false).notNull(),
  deletedAt: timestamp('deleted_at'),
  // Admin decline of a pending-approval (auto-pooled bundle-purchase) batch —
  // orthogonal to isDeleted/deletedAt above: a rejected batch stays visible
  // in its own "Rejected" filter (an audit trail of declined purchases)
  // rather than disappearing into the general Deleted tab. Only meaningful
  // while approved=false; approving or deleting a batch doesn't touch this.
  isRejected: boolean('is_rejected').default(false).notNull(),
  rejectedAt: timestamp('rejected_at'),
  // Set on a NEW batch created by the renewal-checkout flow (see
  // renewalControllers.verifyRenewalPayment) — points back at the completed
  // batch this one continues. Null for every ordinary batch (demo, manual,
  // or a normal bundle-purchase draft). Self-referencing FK, so onDelete is
  // set null rather than cascade: deleting the old completed batch should
  // never take the (possibly already-approved and running) renewal with it.
  renewedFromBatchId: uuid('renewed_from_batch_id').references((): any => batches.id, { onDelete: 'set null' }),
  // Lives on the ORIGINAL (completed) batch, not the renewal batch — drives
  // the "Renew" button's state on that batch (hidden/disabled once a
  // renewal is already in flight). 'none' -> student can renew;
  // 'requested' -> a renewal batch exists and is awaiting admin review;
  // 'approved' -> admin approved it. Reset back to 'none' on rejection so
  // the student can simply try again.
  renewalStatus: text('renewal_status').default('none').notNull(),
  isEvaluation: boolean('is_evaluation').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const batchStudents = pgTable('batch_students', {
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  studentSlotId: uuid('student_slot_id').references(() => studentSubjectSlots.id, { onDelete: 'set null' }),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.batchId, table.studentId] }),
}));

// Course/batch-level moderation actions a teacher can take against one of
// their own students — deliberately scoped to a single batch, never
// platform-wide (a platform-wide ban is a separate admin-only power, see the
// student-management tab). Every row is an audit trail entry regardless of
// type; only MUTE_COURSE_N_DAYS/BAN_COURSE are actually enforced going
// forward (checked in studentJoinRoom) — MUTE_TEMP/KICK_SESSION are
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

// --- Teacher Lead Capture ("Teach for us") ---------------------------------------
// Simple lead form, no auth account is created from this table. Admin reviews and
// manually creates + emails credentials to approved applicants.

export const teacherApplicationStatusEnum = pgEnum('teacher_application_status', ['NEW', 'APPROVED', 'REJECTED']);

export const teacherApplications = pgTable('teacher_applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  fullName: text('full_name').notNull(),
  gender: text('gender'),
  qualification: text('qualification'), // highest degree, e.g. "B.Ed", "M.Sc", "PhD"
  city: text('city'),
  contact: text('contact').notNull(),
  teachingExperience: text('teaching_experience'),
  subjects: text('subjects').notNull().default('[]'), // JSON array
  gradeRange: text('grade_range'), // e.g. "Grades 1-5", "Grades 6-8", "Grades 9-10", "Grades 11-12"
  flexibleHours: boolean('flexible_hours').default(false).notNull(),
  preferredTimeSlots: text('preferred_time_slots').notNull().default('[]'), // JSON array
  boards: text('boards'),
  medium: text('medium'),
  language: text('language'),
  address: text('address'),
  email: text('email').notNull(),
  status: teacherApplicationStatusEnum('status').default('NEW').notNull(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'set null' }), // set once approved
  inviteLink: text('invite_link'), // Supabase set-password link, shown to admin until SMTP exists
  approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Payments ---------------------------------------------------------------------
// One row per (batch, student), created only once a Razorpay payment actually confirms
// (see checkoutSessions below) — razorpayOrderId here is actually the Payment Link's
// reference/id, razorpayPaymentId is the real Razorpay payment id from the callback.

export const paymentStatusEnum = pgEnum('payment_status', ['pending', 'paid', 'failed', 'refunded']);

export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'cascade' }).notNull(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  amount: integer('amount').notNull(), // ₹, total owed for this batch (not per-hour) — already net of any promo discount
  status: paymentStatusEnum('status').default('pending').notNull(),
  razorpayOrderId: text('razorpay_order_id'),
  razorpayPaymentId: text('razorpay_payment_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  paidAt: timestamp('paid_at'),
}, (table) => ({
  uniqueBatchStudent: unique().on(table.batchId, table.studentId),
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

// --- Checkout sessions ---------------------------------------------------------------
// A pending multi-item cart checkout. Nothing in `batches`/`payments`/`studentRequests`
// is created until the payment actually confirms — `itemsJson` is the source of truth
// for what to fulfill at that point, so the amount charged can never be influenced by
// anything the client sends at checkout time.
//
// Uses Razorpay's Checkout.js (an embedded in-page modal opened client-side against
// razorpayOrderId — see razorpay.ts createOrder) rather than the older Payment Links
// redirect flow (razorpayPaymentLinkId/Url, kept only for any still-pending rows from
// before this switch) — Payment Links render as a plain hosted page that looked
// mobile-oriented even on desktop and took the student to a different URL entirely;
// Checkout.js opens as a real modal overlay on the course-selection page itself.

export const checkoutSessionStatusEnum = pgEnum('checkout_session_status', ['pending', 'paid', 'failed']);

export const checkoutSessions = pgTable('checkout_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  itemsJson: text('items_json').notNull(), // [{bundleId, batchSizePreference, preferredTimeSlot}]
  // Staged "confirm your details" edits from the pre-checkout modal — applied to
  // studentPreferences only once payment is actually verified (verifyCheckoutPayment),
  // same staged-until-paid treatment as itemsJson, so an abandoned/failed payment
  // never silently overwrites the student's real profile.
  profileJson: text('profile_json'),
  promoCode: text('promo_code'),
  rawTotal: integer('raw_total').notNull(),
  discountTotal: integer('discount_total').notNull(),
  totalAmount: integer('total_amount').notNull(), // ₹ actually sent to Razorpay
  status: checkoutSessionStatusEnum('status').default('pending').notNull(),
  razorpayOrderId: text('razorpay_order_id'),
  // Legacy Payment Links fields — no longer written by new checkouts, kept for any
  // in-flight sessions created before the Checkout.js switch.
  razorpayPaymentLinkId: text('razorpay_payment_link_id'),
  razorpayPaymentLinkUrl: text('razorpay_payment_link_url'),
  razorpayPaymentId: text('razorpay_payment_id'),
  fulfilledBatchIdsJson: text('fulfilled_batch_ids_json'), // set once fulfilled, for idempotent re-verification
  createdAt: timestamp('created_at').defaultNow().notNull(),
  paidAt: timestamp('paid_at'),
  // Null for ordinary student self-checkout. Set to the parent's user id when a
  // linked parent pays for this student's course from the parents app — audit trail
  // only, does not change who the enrollment/batches/payments rows belong to
  // (studentId above is always the actual student, regardless of who paid).
  paidByUserId: uuid('paid_by_user_id').references(() => users.id, { onDelete: 'set null' }),
});

// --- Support tickets ------------------------------------------------------------------
// Raised by any non-admin role (teacher/student today, parent once that portal exists —
// userRole is a free-text snapshot rather than a FK-constrained enum specifically so a
// future PARENT value doesn't need a migration). category/subcategory are a fixed,
// small, well-known taxonomy (unlike subjects/grades) so they're hardcoded per-frontend
// rather than admin-editable option tables — see SUPPORT_TAXONOMY in each frontend's
// lib/supportTaxonomy.ts, which must stay in sync across host/learn.

export const ticketStatusEnum = pgEnum('ticket_status', ['open', 'in_progress', 'resolved', 'closed']);
export const ticketPriorityEnum = pgEnum('ticket_priority', ['low', 'medium', 'high', 'urgent']);

export const supportTickets = pgTable('support_tickets', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  userRole: text('user_role').notNull(),
  category: text('category').notNull(),
  subcategory: text('subcategory'),
  subject: text('subject').notNull(),
  description: text('description').notNull(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'set null' }),
  batchId: uuid('batch_id').references(() => batches.id, { onDelete: 'set null' }),
  status: ticketStatusEnum('status').default('open').notNull(),
  priority: ticketPriorityEnum('priority').default('medium').notNull(),
  assignedAdminId: uuid('assigned_admin_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at'),
});

// Reply thread on a ticket — the original description lives on the ticket row itself;
// this only holds follow-up messages from either the requester or an admin.
export const supportTicketMessages = pgTable('support_ticket_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  ticketId: uuid('ticket_id').references(() => supportTickets.id, { onDelete: 'cascade' }).notNull(),
  senderId: uuid('sender_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  senderRole: text('sender_role').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classNotes = pgTable('class_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  classId: uuid('class_id').references(() => classes.id, { onDelete: 'cascade' }).notNull(),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  fileName: text('file_name').notNull(),
  fileUrl: text('file_url').notNull(),
  fileType: text('file_type'),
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

// One homework assignment per scheduled class (mirrors classNotes' shape —
// classId-scoped, teacher-owned). filePath is the private-bucket object path
// (signed on read, never stored/returned as a raw URL — same discipline as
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

// One row per student per assignment — the unique constraint is the actual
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
// when null. Demo batches (batches.bundleId IS NULL) are never eligible —
// same "isDemo is just !bundleId" convention already used throughout the
// admin batches UI/cascade-delete logic.

// Payouts are manual, not a Razorpay integration — an admin transfers the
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
  // Nullable despite setTeacherPayoutDetails always requiring/writing them —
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
  // elsewhere) — set to null rather than cascading away if the batch is
  // later deleted, since this is a financial record that must survive that.
  batchId: uuid('batch_id'),
  batchName: text('batch_name').notNull(), // denormalized snapshot — survives batch deletion
  periodStart: timestamp('period_start').notNull(),
  periodEnd: timestamp('period_end').notNull(), // when eligibility was checked / the request was made
  classesCompleted: integer('classes_completed').notNull(), // COMPLETED classes in [periodStart, periodEnd], snapshotted at request time
  requestedAmount: integer('requested_amount').notNull(), // ₹, the batch's rate at request time
  approvedAmount: integer('approved_amount'), // admin can edit before paying; falls back to requestedAmount if never edited
  adminNotes: text('admin_notes'),
  status: teacherPaymentStatusEnum('status').default('requested').notNull(),
  // Storage path (never a raw URL — see storageUrl.ts) to the screenshot/
  // receipt an admin attaches as proof of the manual transfer.
  proofUrl: text('proof_url'),
  // The bank/UPI transaction reference from the actual transfer — required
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
});
