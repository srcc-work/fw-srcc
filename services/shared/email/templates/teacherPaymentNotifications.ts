// Notification/email message bodies for teacher-payout events
// (scheduling-service/src/teacherPaymentControllers.ts).

export function payoutRequested(teacherName: string, amount: number, batchName: string): string {
  return `${teacherName} requested ₹${amount} for "${batchName}".`;
}

export function payoutRejected(batchName: string, reason: string): string {
  return `Your payment request for "${batchName}" was rejected: ${reason}`;
}

export function payoutSent(amount: number, batchName: string): string {
  return `₹${amount} for "${batchName}" has been sent to your account.`;
}
