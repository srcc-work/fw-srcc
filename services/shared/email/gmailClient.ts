import { randomBytes } from 'crypto';
import { renderBrandedEmailHtml, bodyToPlainText, getLogoBytes, LOGO_CID } from './emailTemplate';

// Standard MIME convention wraps base64 body content at 76 chars/line -
// not strictly required by every parser, but well within spec and avoids
// relying on lenient handling of one very long line.
function wrapBase64(b64: string): string {
  return b64.match(/.{1,76}/g)?.join('\r\n') ?? b64;
}

// Email headers are ASCII-only by spec - a raw UTF-8 character (an em-dash
// in a subject line, say) dropped straight into a header corrupts however
// each client happens to guess the encoding. RFC 2047 "encoded word"
// (=?UTF-8?B?<base64>?=) is the correct way to put non-ASCII text in a
// header; skip it entirely when the value is already plain ASCII so most
// headers stay human-readable in a raw dump.
function encodeHeader(value: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7F]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, 'utf-8').toString('base64')}?=`;
}

// `googleapis` is loaded via a dynamic import, never a static `import ...
// from` - a static import crashes at module-load time under Bun (a
// transitive dependency, `gcp-metadata`, fails to resolve: "ENOENT while
// resolving package 'gcp-metadata'"), and this file is reached from
// `sendEmail.ts` -> `notificationHelper.ts`, which every one of the five
// services imports. A static import here took down all five services'
// boot the moment this shipped. The dynamic import below is only ever
// evaluated the first time an email actually needs to send AND Gmail is
// configured (`isGmailConfigured()` gates every call site in
// sendEmail.ts) - until then, and for any environment without
// GMAIL_REFRESH_TOKEN set, this module never touches `googleapis` at all.
let cached: any = null;

export function isGmailConfigured(): boolean {
  return !!(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN);
}

async function getGmailClient(): Promise<any> {
  if (cached) return cached;

  const { google } = await import('googleapis');

  const oauth2Client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI || 'http://localhost:8080/oauth2callback',
  );
  oauth2Client.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });

  cached = google.gmail({ version: 'v1', auth: oauth2Client });
  return cached;
}

// The authenticated account's actual address - Gmail rejects/rewrites a
// From header that doesn't match it (or a verified alias), so this is
// fetched once rather than trusted from env.
let cachedSenderAddress: string | null = null;
async function getSenderAddress(gmail: any): Promise<string> {
  if (cachedSenderAddress) return cachedSenderAddress;
  if (process.env.GMAIL_SENDER_EMAIL) {
    cachedSenderAddress = process.env.GMAIL_SENDER_EMAIL;
    return cachedSenderAddress;
  }
  const profile = await gmail.users.getProfile({ userId: 'me' });
  cachedSenderAddress = profile.data.emailAddress || '';
  return cachedSenderAddress || '';
}

// multipart/related (image + text) wrapping multipart/alternative (text +
// html) - the standard nesting for "HTML email with an inline image", so
// the logo renders as a real embedded image (referenced via `cid:` in the
// HTML) instead of a `data:` URI, which Gmail strips from message bodies
// entirely (renders broken, dumps the base64 as a stray attachment).
function encodeMimeMessage(fromAddress: string, fromName: string, to: string, subject: string, body: string, replyTo?: string): string {
  const relatedBoundary = `flextudy_rel_${randomBytes(12).toString('hex')}`;
  const altBoundary = `flextudy_alt_${randomBytes(12).toString('hex')}`;
  const html = renderBrandedEmailHtml({ senderLabel: fromName, subject, body });
  const text = bodyToPlainText(body, fromName);
  const logoBase64 = wrapBase64(getLogoBytes().toString('base64'));

  const lines = [
    `From: "${encodeHeader(fromName)}" <${fromAddress}>`,
    `To: ${to}`,
    ...(replyTo ? [`Reply-To: ${replyTo}`] : []),
    `Subject: ${encodeHeader(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/related; boundary="${relatedBoundary}"`,
    '',
    `--${relatedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    text,
    '',
    `--${altBoundary}`,
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    html,
    '',
    `--${altBoundary}--`,
    '',
    `--${relatedBoundary}`,
    'Content-Type: image/png',
    'Content-Transfer-Encoding: base64',
    `Content-ID: <${LOGO_CID}>`,
    'Content-Disposition: inline; filename="logo.png"',
    '',
    logoBase64,
    '',
    `--${relatedBoundary}--`,
  ];
  const raw = lines.join('\r\n');
  return Buffer.from(raw).toString('base64url');
}

// fromAddress override must be a verified "Send mail as" alias on the
// authenticated Gmail account (Settings -> Accounts and Import) - Gmail
// silently rewrites the From header back to the primary address otherwise.
// noreply@flextudy.in and support@flextudy.in are both verified aliases as
// of 2026-08-23 (confirmed via a real send + inbox check) - see
// sendEmail.ts for the actual defaults every call site gets.
export async function sendGmailMessage(to: string, subject: string, body: string, fromName = 'Flextudy', fromAddress?: string, replyTo?: string): Promise<void> {
  const gmail = await getGmailClient();
  const resolvedFrom = fromAddress || await getSenderAddress(gmail);
  await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw: encodeMimeMessage(resolvedFrom, fromName, to, subject, body, replyTo) },
  });
}
