export interface SubjectSlotSummary {
  id: string;
  subject: string;
  grade: string;
  pricePerHour: number;
}

export interface StudentDirectoryEntry {
  id: string;
  fullName: string;
  email: string;
  grade: string | null;
  boardPreferred: string | null;
  // Confirmed via the checkout wizard's "confirm your details" step — may
  // differ from fullName/email above (account-level, from signup).
  officialName: string | null;
  officialPhone: string | null;
  city: string | null;
  gender: string | null;
  batchSizePreference: "solo" | "duo" | "squad" | null;
  demoTimeSlot: string | null;
  parentName: string | null;
  parentPhone: string | null;
  flexibleHours: boolean;
  subjectSlots: SubjectSlotSummary[];
  batchCount: number;
  existingBatches: {
    id: string;
    subject: string;
    grade: string;
    name: string;
    availability: Record<string, any>;
    bundleId: string | null;
  }[];
}

export interface TeacherDirectoryEntry {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  flexibleHours: boolean;
  existingBatches: {
    id: string;
    subject: string;
    grade: string;
    name: string;
    availability: Record<string, any>;
    bundleId: string | null;
  }[];
}

export interface DemoRequest {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  requestType: "demo" | "batch";
  grade: string;
  boardPreferred: string | null;
  subjects: string[];
  officialName: string | null;
  officialPhone: string | null;
  gender: string | null;
  city: string | null;
  parentName: string | null;
  parentPhone: string | null;
  batchSizePreference: "solo" | "duo" | "squad" | null;
  demoTimeSlot: string | null;
  notes: string;
  status: "pending" | "assigned" | "no_match";
  assignedBatchId: string | null;
  createdAt: string;
}

export interface Batch {
  id: string;
  teacherId: string;
  bundleId: string | null;
  isDemo?: boolean;
  isCompleted?: boolean;
  subject: string;
  grade: string;
  name: string;
  description?: string | null;
  availability: Record<string, any>;
  monthlyPrice: number | null;
  maxStudents: number;
  startDate: string | null;
  endDate?: string | null;
  approved: boolean;
  studentCount: number;
  isDeleted?: boolean;
  deletedAt?: string | null;
  isRejected?: boolean;
  rejectedAt?: string | null;
  teacherName?: string;
  students?: { id: string; name: string; email: string }[];
  createdAt: string;
  recordingEnabled?: boolean;
  recordingExpiryDays?: number;
  // 'client' = teacher's browser captures + uploads via MediaRecorder (default,
  // zero LiveKit egress cost). 'livekit' = LiveKit Cloud per-track egress.
  // Independently editable per batch anytime, never re-read from the bundle
  // after creation — see the identical schema comment on batches.recordingMode.
  recordingMode?: "livekit" | "client";
  // 'whiteboard' = teacher's Excalidraw live-syncs to students (today's
  // behavior). 'screenshare' = teacher's whiteboard only reaches students via
  // a real screenshare track, no live data-channel sync. Independently
  // editable per batch anytime, same as recordingMode above.
  whiteboardMode?: "whiteboard" | "screenshare";
  // Off by default — a parent watching live is opt-in per batch, set at
  // creation or edit time, never inherited from a bundle.
  parentsCanJoin?: boolean;
  // On by default — per-batch student device permissions, enforced
  // server-side in studentJoinRoom's LiveKit grant (canPublishSources).
  studentCamEnabled?: boolean;
  studentMicEnabled?: boolean;
  studentScreenshareEnabled?: boolean;
  // Admin per-batch monthly payout rate for the teacher — required at
  // creation for non-demo batches, shown on the teacher's billing page.
  teacherPaymentRate?: number | null;
  // Time slots purchasers said they'd prefer at checkout (course-selection's
  // pre-payment modal) — a hint for scheduling, not a commitment; only ever
  // populated for pending-approval (unapproved) auto-pooled purchase batches.
  preferredTimeSlots?: string[];
  // Set only on a batch created by the renewal-checkout flow — points back
  // at the completed batch it continues. renewedFromBatchName is the
  // denormalized name of that original batch, for display without a
  // separate lookup.
  renewedFromBatchId?: string | null;
  renewedFromBatchName?: string | null;
  // Lives on the ORIGINAL (completed) batch — 'none' | 'requested' | 'approved'.
  renewalStatus?: string;
  // Admin-scheduled teacher-applicant evaluation class, not a real student
  // batch — see auth-service's createEvaluationBatch. Kept out of the main
  // Batches tab and shown in its own Evaluation tab instead.
  isEvaluation?: boolean;
}

export type BundleType = "individual" | "combo" | "full" | "language";
export type BatchSize = "solo" | "duo" | "squad";

export interface Bundle {
  id: string;
  name: string;
  description?: string | null;
  subjects: string[];
  grades: string[];
  boards: string[];
  languages: string[];
  monthlyPrice: number;
  bundleType: BundleType;
  isFeatured: boolean;
  // subject -> day -> weekly slots. A suggested schedule template set by admin
  // when creating the bundle; batch approval prefills from this but can adjust.
  subjectSchedule: Record<string, Record<string, { enabled: boolean; slots?: { from: string; to: string }[] }>>;
  listPrice: number | null;
  // Presence of a key = that size is offered for this bundle at that price.
  // Raw, admin-editable base price — NOT post-discount (see effectiveMonthlyPrice).
  pricingBySize: Partial<Record<BatchSize, number>>;
  createdAt: string;
  // Count of approved batches currently running under this bundle — derived
  // server-side, not stored.
  activeBatchCount: number;
  // Admin-set promotional discount, applied on top of monthlyPrice/pricingBySize
  // at read time — students always see effectiveMonthlyPrice/effectivePricingBySize,
  // never the raw base price directly.
  discountType: "percent" | "flat" | null;
  discountValue: number | null;
  discountLabel: string | null;
  effectiveMonthlyPrice: number;
  effectivePricingBySize: Partial<Record<BatchSize, number>>;
  // Recording policy every batch created from this bundle inherits at creation
  // time — see the identical schema comment on the backend's bundles table.
  recordingEnabled: boolean;
  recordingExpiryDays: number;
  // Template value only — see the identical field on Batch above for the
  // real, independently-editable one.
  recordingMode: "livekit" | "client";
  // Template value only — see the identical field on Batch above.
  whiteboardMode: "whiteboard" | "screenshare";
}

export interface OptionEntry {
  id: string;
  name: string;
}
