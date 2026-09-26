// Notification/email message bodies for teacher-payroll events
// (scheduling-service/src/payrollControllers.ts, plus the legacy payout
// handlers in teacherPaymentControllers.ts that still settle old requests).

const inr = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export function payoutRejected(batchName: string, reason: string): string {
  return `Your payment request for "${batchName}" was rejected: ${reason}`;
}

export function payoutSent(amount: number, batchName: string): string {
  return `${inr(amount)} for "${batchName}" has been sent to your account.`;
}

export function payslipFinalizedMessage(periodLabel: string, netAmount: number): string {
  return `Your ${periodLabel} payslip is ready: net pay ${inr(netAmount)}. Open Earnings & Payroll to see the full breakdown. Payment follows once the transfer is made.`;
}

export function payslipPaidMessage(periodLabel: string, netAmount: number, transactionId: string): string {
  return `${inr(netAmount)} for ${periodLabel} has been sent to your account (ref ${transactionId}).`;
}
