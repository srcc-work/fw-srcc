export interface Registration {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    grade: string | null;
    admissionDetails?: Record<string, string | null> | null;
    status: "REGISTERED" | "REG_FEE_PAID" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
    registrationFeeAmount: number;
    regFeePaidAt: string | null;
    selectedCohortId: string | null;
    cohortName: string | null;
    reviewNote: string | null;
    assignedBatchId: string | null;
    createdUserId: string | null;
    createdAt: string;
}
