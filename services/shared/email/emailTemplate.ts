import { readFileSync } from 'fs';
import { join } from 'path';

// Gmail (and several other clients) strip `data:` URIs out of an <img src>
// in HTML mail entirely — it renders as a broken image, and the base64
// blob that was inline in the body shows up as a stray attachment instead.
// The only reliable cross-client way to embed an image in an email is a
// real inline attachment referenced by Content-ID (`cid:`), built as a
// multipart/related part in gmailClient.ts — this just exposes the raw
// bytes for that, and the HTML below points at the fixed `cid:` name both
// sides agree on rather than embedding the image data itself.
export const LOGO_CID = 'flextudy-logo';

let logoBytes: Buffer | null = null;
export function getLogoBytes(): Buffer {
  if (!logoBytes) logoBytes = readFileSync(join((import.meta as any).dir, 'assets', 'logo.png'));
  return logoBytes;
}

const BRAND_NAVY = '#0f172a';
const BRAND_ACCENT = '#0ea5e9';
const BRAND_MUTED = '#64748b';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function bodyToHtml(body: string): string {
  let escaped = escapeHtml(body);
  const urlRegex = /(https?:\/\/[^\s]+[^.,;?!\s"'>])/g;
  escaped = escaped.replace(urlRegex, (url) => {
    return `<span style="display:block; margin: 16px 0;"><a href="${url}" style="display:inline-block; padding: 10px 20px; background-color: ${BRAND_ACCENT}; color: #ffffff; font-size: 14px; text-decoration: none; border-radius: 6px; font-weight: 600;">Open Link</a></span>`;
  });
  return escaped.replace(/\n/g, '<br>');
}

export interface BrandedEmailParams {
  senderLabel: string;
  subject: string;
  body: string;
}

/** Wraps a plain-text notification body in a branded HTML shell — logo,
 * "Flextudy" wordmark, and the sender label (varies per notification
 * category, e.g. "Flextudy Classes" vs "Flextudy Announcements") so a
 * recipient can tell at a glance what kind of update this is, matching how
 * the subject/from name already differ per category everywhere else. */
export function renderBrandedEmailHtml({ senderLabel, subject, body }: BrandedEmailParams): string {
  const logo = `cid:${LOGO_CID}`;
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(15,23,42,0.08);">
          <tr>
            <td style="background-color:${BRAND_NAVY};padding:24px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <img src="${logo}" width="32" height="32" alt="Flextudy" style="display:block;border-radius:8px;">
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:0.2px;">Flextudy</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 0;">
              <span style="display:inline-block;margin-top:20px;padding:4px 10px;background-color:#e0f2fe;color:#0369a1;font-size:12px;font-weight:600;border-radius:999px;letter-spacing:0.3px;text-transform:uppercase;">${escapeHtml(senderLabel)}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 32px 4px;">
              <h1 style="margin:0;color:${BRAND_NAVY};font-size:20px;line-height:1.35;font-weight:700;">${escapeHtml(subject)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 32px 28px;">
              <p style="margin:0;color:#334155;font-size:15px;line-height:1.6;">${bodyToHtml(body)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;color:${BRAND_MUTED};font-size:12px;line-height:1.5;">
                Sent by <strong>${escapeHtml(senderLabel)}</strong> on behalf of Flextudy. You're receiving this because of activity on your Flextudy account.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function bodyToPlainText(body: string, senderLabel: string): string {
  return `${body}\n\n—\nSent by ${senderLabel} on behalf of Flextudy.`;
}

export { BRAND_NAVY, BRAND_ACCENT };
