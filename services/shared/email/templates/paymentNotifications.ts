// Notification/email message bodies for payment-related events
// (scheduling-service/src/paymentControllers.ts). These double as both the
// in-app notification text and the emailed body (wrapped in the branded
// HTML shell by emailTemplate.ts) — kept short and single-purpose per
// notification type, same convention as the notification's own `title`.

export function paymentReceivedByTeacher(payerName: string, batchName: string): string {
  return `${payerName} paid for "${batchName}".`;
}

export function paymentConfirmedForStudent(batchName: string): string {
  return `Your payment for "${batchName}" was received — you can now join this batch's classes.`;
}

export function paymentConfirmedForParent(studentName: string, batchName: string): string {
  return `${studentName}'s payment for "${batchName}" was received.`;
}

export function paymentReminder(amount: number, batchName: string, status: string): string {
  return `Your payment of ₹${amount.toLocaleString("en-IN")} for "${batchName}" is ${status}. Please retry from your Payments page.`;
}
