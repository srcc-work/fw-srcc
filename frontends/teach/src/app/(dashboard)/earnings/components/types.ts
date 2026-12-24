export type PayType = "SALARIED" | "PER_CLASS" | "PERCENTAGE" | "SESSION";
export type PayslipStatus = "FINALIZED" | "PAID";
export type LineType = "BONUS" | "INCENTIVE" | "DEDUCTION";

export interface ClassBreakdownEntry {
    batchId: string | null;
    batchName: string;
    classes: number;
    rate: number;
    amount: number;
}

export interface PayslipSummary {
    id: string;
    period: string;
    periodLabel: string;
    status: PayslipStatus;
    payType: PayType;
    classesCompleted: number;
    grossAmount: number;
    deductionTotal: number;
    netAmount: number;
    paidAt: string | null;
}

export interface PayslipDetail extends PayslipSummary {
    baseSalary: number;
    classBreakdown: ClassBreakdownEntry[];
    earningsAmount: number;
    bonusTotal: number;
    incentiveTotal: number;
    transactionId: string | null;
    proofUrl: string | null;
    paidNotes: string | null;
    lines: { id: string; type: LineType; label: string; amount: number; reason: string | null }[];
}

export interface CurrentPayroll {
    periodLabel: string;
    payType: PayType;
    baseSalary: number;
    classesCompleted: number;
    classBreakdown: ClassBreakdownEntry[];
    earningsAmount: number;
}

export const LINE_TYPE_LABEL: Record<LineType, string> = { BONUS: "Bonus", INCENTIVE: "Incentive", DEDUCTION: "Deduction" };
export const PAY_TYPE_LABEL: Record<PayType, string> = { SALARIED: "Monthly salary", PER_CLASS: "Per class", PERCENTAGE: "Share of fees", SESSION: "Per session" };
