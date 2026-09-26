export interface FeeInstallment {
    id: string;
    installmentNumber: number;
    amount: number;
    dueDate: string;
    status: "PENDING" | "DUE" | "PAID" | "OVERDUE" | "BLOCKED";
    paidAt: string | null;
}

export interface FeePlan {
    id: string;
    totalAmount: number;
    planType: "FULL" | "EMI" | null;
    installmentCount: number;
    status: "ACTIVE" | "COMPLETED" | "CANCELLED";
    batch: { name: string; subject: string; grade: string };
    installments: FeeInstallment[];
}
