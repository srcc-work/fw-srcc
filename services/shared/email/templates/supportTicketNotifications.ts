// Notification/email message bodies for support-ticket events
// (scheduling-service/src/supportTicketControllers.ts).

export function newTicketRaised(requesterName: string, requesterRole: string, subject: string): string {
  return `${requesterName} (${requesterRole.toLowerCase()}) raised a ticket: "${subject}"`;
}

export function ticketReplyForRequester(subject: string): string {
  return `"${subject}" has a new reply.`;
}

export function ticketReplyForAdmins(subject: string): string {
  return `"${subject}" has a new reply from the requester.`;
}

export function ticketStatusChanged(subject: string, status: string, adminName: string): string {
  return `"${subject}" has been marked ${status} by ${adminName}.`;
}
