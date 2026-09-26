export type DoubtStatus = "NEW" | "IN_PROGRESS" | "ANSWERED" | "RESOLVED";

export const DOUBT_STATUSES: { status: DoubtStatus; label: string }[] = [
    { status: "NEW", label: "New" },
    { status: "IN_PROGRESS", label: "In progress" },
    { status: "ANSWERED", label: "Answered" },
    { status: "RESOLVED", label: "Resolved" },
];

export const DOUBT_STATUS_TONE: Record<DoubtStatus, "info" | "warning" | "success" | "neutral"> = {
    NEW: "info",
    IN_PROGRESS: "warning",
    ANSWERED: "success",
    RESOLVED: "neutral",
};

export interface Doubt {
    id: string;
    batchId: string;
    batchName: string;
    subject: string;
    question: string;
    description: string | null;
    attachmentUrl: string | null;
    status: DoubtStatus;
    answer: string | null;
    answerAttachmentUrl: string | null;
    answeredAt: string | null;
    resolvedAt: string | null;
    createdAt: string;
    studentName: string;
}
