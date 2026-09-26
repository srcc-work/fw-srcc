export type PayType = "SALARIED" | "PER_CLASS";
export type LineType = "BONUS" | "INCENTIVE" | "DEDUCTION";
export type PayslipStatus = "DRAFT" | "FINALIZED" | "PAID";

export interface PayslipLine {
    id: string;
    type: LineType;
    label: string;
    amount: number;
    reason: string | null;
}

export interface ClassBreakdownEntry {
    batchId: string | null;
    batchName: string;
    classes: number;
    rate: number;
    amount: number;
}

export interface Payslip {
    id: string;
    runId: string;
    teacherId: string;
    teacherName: string | null;
    teacherEmail: string | null;
    payType: PayType;
    baseSalary: number;
    classesCompleted: number;
    classBreakdown: ClassBreakdownEntry[];
    earningsAmount: number;
    bonusTotal: number;
    incentiveTotal: number;
    deductionTotal: number;
    grossAmount: number;
    netAmount: number;
    status: PayslipStatus;
    transactionId: string | null;
    proofUrl: string | null;
    paidNotes: string | null;
    paidAt: string | null;
    lines: PayslipLine[];
}

export interface PayrollRun {
    id: string;
    period: string;
    periodLabel: string;
    status: "DRAFT" | "FINALIZED";
    finalizedAt: string | null;
    teacherCount: number;
    totalNet: number;
    paidCount: number;
    paidNet: number;
}

export interface PayrollRunDetail {
    id: string;
    period: string;
    periodLabel: string;
    status: "DRAFT" | "FINALIZED";
    isCurrentMonth: boolean;
}

export interface TeacherPayProfile {
    teacherId: string;
    fullName: string;
    email: string;
    payType: PayType;
    baseSalary: number;
    hasPayoutDetails: boolean;
}

export interface PayoutDetails {
    accountHolderName: string;
    payoutMethod: "bank" | "vpa";
    maskedDetail: string;
    accountNumber: string | null;
    ifsc: string | null;
    vpa: string | null;
    email: string | null;
    contact: string | null;
}

export const LINE_TYPE_LABEL: Record<LineType, string> = { BONUS: "Bonus", INCENTIVE: "Incentive", DEDUCTION: "Deduction" };
export const PAY_TYPE_LABEL: Record<PayType, string> = { SALARIED: "Fixed salary", PER_CLASS: "Per class" };

export const formatInr = (amount: number) => `${amount < 0 ? "-" : ""}₹${Math.abs(amount).toLocaleString("en-IN")}`;

export function payslipLineTotals(lines: PayslipLine[]) {
    const sum = (t: LineType) => lines.filter((l) => l.type === t).reduce((s, l) => s + l.amount, 0);
    return { bonus: sum("BONUS"), incentive: sum("INCENTIVE"), deduction: sum("DEDUCTION") };
}
