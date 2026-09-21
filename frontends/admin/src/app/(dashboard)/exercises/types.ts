export interface AdminExam {
    id: string;
    batchId: string | null;
    title: string;
    description: string | null;
    maxScore: number;
    questionCount: number;
    courseTitle: string;
    subject: string | null;
    teacherName: string | null;
    startTime: string | null;
    endTime: string | null;
    durationMinutes: number | null;
    category: string | null;
    status: "PUBLISHED" | "DRAFT" | "ARCHIVED";
    submissionCount: number;
    rosterSize: number;
    submissionRate: number | null;
    averageScore: number;
}

export type TestLifecycle = "DRAFT" | "SCHEDULED" | "LIVE" | "COMPLETED" | "ARCHIVED";

export function deriveLifecycle(exam: AdminExam): TestLifecycle {
    if (exam.status === "DRAFT") return "DRAFT";
    if (exam.status === "ARCHIVED") return "ARCHIVED";
    const now = Date.now();
    const start = exam.startTime ? new Date(exam.startTime).getTime() : null;
    const end = exam.endTime ? new Date(exam.endTime).getTime() : null;
    if (start && now < start) return "SCHEDULED";
    if (end && now > end) return "COMPLETED";
    if (start && end && now >= start && now <= end) return "LIVE";
    return "COMPLETED";
}
