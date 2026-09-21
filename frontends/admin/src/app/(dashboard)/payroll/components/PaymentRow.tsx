export interface TeacherPayment {
    id: string;
    teacherId: string;
    teacherName: string | null;
    teacherEmail: string | null;
    batchId: string | null;
    batchName: string;
    periodStart: string;
    periodEnd: string;
    requestedAmount: number;
    approvedAmount: number | null;
    status: "requested" | "approved" | "paid" | "rejected" | "failed";
    adminNotes: string | null;
    rejectionReason: string | null;
    proofUrl: string | null;
    transactionId: string | null;
    requestedAt: string;
    decidedAt: string | null;
    paidAt: string | null;
}
