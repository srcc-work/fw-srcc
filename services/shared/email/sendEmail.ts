// Sends via Gmail API when GMAIL_CLIENT_ID/GMAIL_CLIENT_SECRET/
// GMAIL_REFRESH_TOKEN are all set (see gmailClient.ts + qa/scratch/
// gmail-oauth-setup.ts for the one-time consent flow that mints the refresh
// token) - falls back to logging to stdout otherwise, so a missing/not-yet-
// configured credential never breaks a call site. Every call site in the
// codebase already goes through this one function and this exact signature.

import { isGmailConfigured, sendGmailMessage } from './gmailClient';

// Both verified as real "Send mail as" aliases on the Gmail account behind
// GMAIL_REFRESH_TOKEN (confirmed 2026-08-23 via a real send + inbox check).
// Every call site used to fall through to GMAIL_SENDER_EMAIL (a personal
// gmail.com inbox) for From - these two replace that as the actual sending
// identity so recipients see a flextudy.in address, not a personal one.
const DEFAULT_FROM_ADDRESS = process.env.GMAIL_NOREPLY_EMAIL || 'noreply@flextudy.in';
const DEFAULT_REPLY_TO = process.env.GMAIL_SUPPORT_EMAIL || 'support@flextudy.in';

export interface SendEmailParams {
  to: string;
  subject: string;
  body: string;
  // Display name shown as the sender (e.g. "Flextudy Classes" vs "Flextudy
  // Announcements") - lets a recipient tell what kind of email this is at a
  // glance. Defaults to the generic "Flextudy" brand name.
  fromName?: string;
  // Sender address override. Must be a verified "Send mail as" alias on the
  // Gmail account, or Gmail rewrites it back to the primary address.
  // Defaults to noreply@flextudy.in.
  from?: string;
  // Where replies actually land. Defaults to support@flextudy.in since the
  // From address above is a noreply mailbox nobody should reply into.
  // Pass null to omit the header entirely (rare - only if a specific email
  // truly shouldn't invite replies anywhere).
  replyTo?: string | null;
}

export async function sendEmail({ to, subject, body, fromName, from, replyTo }: SendEmailParams): Promise<void> {
  if (!to) return;

  const resolvedFrom = from || DEFAULT_FROM_ADDRESS;
  const resolvedReplyTo = replyTo === null ? undefined : (replyTo || DEFAULT_REPLY_TO);

  if (!isGmailConfigured()) {
    console.log(`[MockEmail] From: ${resolvedFrom}\nReply-To: ${resolvedReplyTo || '(none)'}\nTo: ${to}\nSubject: ${subject}\n${body}\n`);
    return;
  }

  try {
    await sendGmailMessage(to, subject, body, fromName, resolvedFrom, resolvedReplyTo);
  } catch (err: any) {
    console.error('[GmailEmail] Failed to send:', err.message);
  }
}
