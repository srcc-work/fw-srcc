// Notification/email message bodies for payment-related events
// (scheduling-service/src/paymentControllers.ts). These double as both the
// in-app notification text and the emailed body (wrapped in the branded
// HTML shell by emailTemplate.ts) - kept short and single-purpose per
// notification type, same convention as the notification's own `title`.

export function paymentReceivedByTeacher(payerName: string, batchName: string): string {
  return `${payerName} paid for "${batchName}".`;
}

export function paymentConfirmedForStudent(batchName: string): string {
  return `Your payment for "${batchName}" was received - you can now join this batch's classes.`;
}

export function paymentReminder(amount: number, batchName: string, status: string): string {
  return `Your payment of ₹${amount.toLocaleString("en-IN")} for "${batchName}" is ${status}. Please retry from your Payments page.`;
}

export function feeAllocatedOnEnrollment(amount: number, batchName: string): string {
  return `A fee of ₹${amount.toLocaleString("en-IN")} has been allocated for "${batchName}". Visit your Fees tab to pay in full or set up EMI.`;
}

export function feePlanCancelled(batchName: string): string {
  return `Your fee plan for "${batchName}" has been cancelled by the admin.`;
}

export function installmentDueReminder(amount: number, batchName: string, installmentNumber: number, dueDate: Date): string {
  return `Installment ${installmentNumber} (₹${amount.toLocaleString("en-IN")}) for "${batchName}" is due on ${dueDate.toLocaleDateString('en-IN')}. Pay from your Fees tab.`;
}

export function installmentOverdueBlocked(amount: number, batchName: string, installmentNumber: number): string {
  return `Installment ${installmentNumber} (₹${amount.toLocaleString("en-IN")}) for "${batchName}" is overdue. Access to this batch's classes, recordings and chat has been paused until you pay.`;
}

export function adminOverrideUnblocked(batchName: string, days: number): string {
  return `Admin has restored your access to "${batchName}" for ${days} more day${days === 1 ? '' : 's'} while your fee payment is pending.`;
}
