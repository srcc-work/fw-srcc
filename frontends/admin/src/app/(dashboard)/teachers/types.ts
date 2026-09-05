export interface TeacherApplication {
  id: string;
  fullName: string;
  gender: string | null;
  // Multi-select on the Teach With Us form now — see auth-service's
  // parseMultiValue for backward compat with pre-multi-select applications.
  qualification: string[];
  city: string | null;
  contact: string;
  teachingExperience: string | null;
  subjects: string[];
  gradeRange: string[];
  flexibleHours: boolean;
  preferredTimeSlots: string[];
  boards: string[];
  medium: string[];
  language: string[];
  address: string | null;
  email: string;
  status: "NEW" | "APPROVED" | "REJECTED";
  teacherId: string | null;
  inviteLink: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  evaluationBatch?: any;
  evaluationClass?: any;
}
