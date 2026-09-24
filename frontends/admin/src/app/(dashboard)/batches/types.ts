export interface StudentDirectoryEntry {
  id: string;
  fullName: string;
  email: string;
  flexibleHours: boolean;
  batchCount: number;
  existingBatches: {
    id: string;
    subject: string;
    grade: string;
    name: string;
    availability: Record<string, any>;
    cohortId: string;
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
    cohortId: string;
  }[];
}

export interface Cohort {
  id: string;
  name: string;
  grade: string;
  subjects: string[];
  fee: number;
  description: string | null;
  // subject -> day -> weekly slots. Optional template - a new section's
  // schedule prefills from this but is independently editable afterward,
  // same inheritance pattern as recording/whiteboard defaults below.
  subjectSchedule: Record<string, Record<string, { enabled: boolean; slots?: { from: string; to: string }[] }>> | null;
  recordingEnabled: boolean;
  recordingExpiryDays: number;
  recordingMode: "livekit" | "client" | "economy";
  whiteboardMode: "whiteboard" | "screenshare";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Batch {
  id: string;
  teacherId: string;
  // Which cohort template this section belongs to, and this section's own
  // label within that cohort (e.g. "A", "B") - a cohort can have multiple
  // parallel sections, each its own Batch row with its own roster/capacity.
  cohortId: string;
  sectionName: string;
  isCompleted?: boolean;
  subject: string;
  grade: string;
  name: string;
  description?: string | null;
  availability: Record<string, any>;
  maxStudents: number;
  startDate: string | null;
  // Nullable - null means the section runs indefinitely; admin sets a real
  // date only when they decide to actually end it.
  endDate?: string | null;
  studentCount: number;
  isDeleted?: boolean;
  deletedAt?: string | null;
  teacherName?: string;
  students?: { id: string; name: string; email: string }[];
  createdAt: string;
  recordingEnabled?: boolean;
  recordingExpiryDays?: number;
  // 'client' = teacher's browser captures + uploads via MediaRecorder (default,
  // zero LiveKit egress cost). 'livekit' = LiveKit Cloud per-track egress.
  // 'economy' = same browser/direct-S3 path as 'client', but only screenshare
  // + a client-mixed teacher+student audio track is recorded - no individual
  // camera/mic tracks, still zero egress cost. Independently editable per
  // batch anytime, never re-read from the cohort after creation - see the
  // identical schema comment on batches.recordingMode.
  recordingMode?: "livekit" | "client" | "economy";
  // 'whiteboard' = teacher's Excalidraw live-syncs to students (today's
  // behavior). 'screenshare' = teacher's whiteboard only reaches students via
  // a real screenshare track, no live data-channel sync. Independently
  // editable per batch anytime, same as recordingMode above.
  whiteboardMode?: "whiteboard" | "screenshare";
  // On by default - per-batch student device permissions, enforced
  // server-side in studentJoinRoom's LiveKit grant (canPublishSources).
  studentCamEnabled?: boolean;
  studentMicEnabled?: boolean;
  studentScreenshareEnabled?: boolean;
  // Admin per-batch monthly payout rate for the teacher - required at
  // creation, shown on the teacher's billing page.
  teacherPaymentRate?: number | null;
  // Admin-scheduled teacher-applicant evaluation class, not a real student
  // batch. Kept out of the main Batches tab and shown in its own Evaluation
  // tab instead.
  isEvaluation?: boolean;
}

export interface OptionEntry {
  id: string;
  name: string;
}
