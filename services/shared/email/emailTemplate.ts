import { readFileSync } from 'fs';
import { join } from 'path';

// Gmail (and several other clients) strip `data:` URIs out of an <img src>
// in HTML mail entirely - it renders as a broken image, and the base64
// blob that was inline in the body shows up as a stray attachment instead.
// The only reliable cross-client way to embed an image in an email is a
// real inline attachment referenced by Content-ID (`cid:`), built as a
// multipart/related part in gmailClient.ts - this just exposes the raw
// bytes for that, and the HTML below points at the fixed `cid:` name both
// sides agree on rather than embedding the image data itself.
export const LOGO_CID = 'srcc-logo';

let logoBytes: Buffer | null = null;
export function getLogoBytes(): Buffer {
  if (!logoBytes) logoBytes = readFileSync(join((import.meta as any).dir, 'assets', 'logo.png'));
  return logoBytes;
}

const BRAND_NAVY = '#11224E';
const BRAND_ACCENT = '#f87b1b';
const BRAND_MUTED = '#64748b';

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function bodyToHtml(body: string): string {
  let escaped = escapeHtml(body);
  const urlRegex = /(https?:\/\/[^\s]+[^.,;?!\s"'>])/g;
  escaped = escaped.replace(urlRegex, (url) => {
    return `<span style="display:block; margin: 20px 0;"><a href="${url}" style="display:inline-block; padding: 12px 24px; background-color: ${BRAND_NAVY}; color: #ffffff; font-size: 14px; text-decoration: none; border-radius: 8px; font-weight: 600;">Continue</a></span>`;
  });
  return escaped.replace(/\n/g, '<br>');
}

export interface BrandedEmailParams {
  senderLabel: string;
  subject: string;
  body: string;
}

/** Wraps a plain-text notification body in a branded HTML sheet: bare logo on
 * the left and the sender label on the right of one masthead row, a hairline
 * rule, the subject, the body, and a two-part footer. The sender label varies
 * per notification category (e.g. "SRCC Classes" vs "SRCC Announcements") so a
 * recipient can tell at a glance what kind of update this is. */
export function renderBrandedEmailHtml({ senderLabel, subject, body }: BrandedEmailParams): string {
  const logo = `cid:${LOGO_CID}`;
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#eef1f6;font-family:Roboto,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eef1f6;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #d9dfe9;border-radius:12px;">
          <tr>
            <td style="padding:28px 36px 20px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <img src="${logo}" width="28" height="33" alt="SRCC" style="display:block;border:0;">
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="color:${BRAND_ACCENT};font-size:12px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;">${escapeHtml(senderLabel)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 36px;">
              <div style="height:1px;line-height:1px;font-size:1px;background-color:#d9dfe9;">&nbsp;</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 36px 0;">
              <h1 style="margin:0;color:${BRAND_NAVY};font-size:22px;line-height:1.3;font-weight:700;">${escapeHtml(subject)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 36px 32px;">
              <p style="margin:0;color:#334155;font-size:15px;line-height:1.65;">${bodyToHtml(body)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 36px 28px;">
              <p style="margin:0;color:${BRAND_MUTED};font-size:12px;line-height:1.6;">
                You are receiving this because of activity on your SRCC account.<br>
                Sent by ${escapeHtml(senderLabel)}.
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
  return `${body}\n\n-\nSent by ${senderLabel}.`;
}

export { BRAND_NAVY, BRAND_ACCENT };
