import { db } from "../db";
import { emailLogs } from "../schema";
import { sendEmail } from "./sendEmail";
import { authLinkSubject, authLinkBody, type AuthLinkType } from "./templates/authLinks";

// The auth frontend callback URL — where GoTrue redirects after token verification.
// Without an explicit redirect_to, GoTrue falls back to GOTRUE_SITE_URL which is
// api.flextudy.in (the API gateway), landing users there instead of the auth UI.
const AUTH_FRONTEND_CALLBACK = process.env.AUTH_FRONTEND_URL
  ? `${process.env.AUTH_FRONTEND_URL}/auth/callback`
  : "https://auth.flextudy.in/auth/callback";

// Calls GoTrue admin generate_link, then sends the email ourselves via Gmail.
// GoTrue's generate_link does NOT send email on its own when GoTrue has no SMTP
// configured (our self-hosted docker-compose setup) — it just returns the
// action_link in the JSON response. We must read that link and dispatch the
// email through Gmail. Used by every user-facing auth email (signup
// confirmation, password recovery, admin resend/invite) so none of them
// silently depend on GoTrue's own (unconfigured) mailer.
export async function generateAuthLink(
  type: string,
  email: string,
  userId: string | null,
  triggeredBy: string | null,
  linkType: AuthLinkType,
): Promise<{ ok: boolean; error?: string }> {
  const linkRes = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: process.env.SUPABASE_SERVICE_ROLE_KEY! },
    // redirect_to tells GoTrue where to redirect the user AFTER token verification.
    // Omitting it means GoTrue uses GOTRUE_SITE_URL (api.flextudy.in = the API
    // gateway), landing users on a JSON response page instead of the auth UI.
    body: JSON.stringify({ type: linkType, email, redirect_to: AUTH_FRONTEND_CALLBACK }),
  });

  const resJson = await linkRes.json().catch(() => ({}));

  if (!linkRes.ok) {
    const errorMessage = resJson.msg || resJson.error_description || "GoTrue error";
    await db.insert(emailLogs).values({ type, recipientUserId: userId, recipientEmail: email, triggeredBy, status: "failed", errorMessage });
    return { ok: false, error: errorMessage };
  }

  // action_link is the full verification URL GoTrue generated.
  // We send it ourselves since GoTrue has no SMTP configured.
  const actionLink: string = resJson.action_link || resJson.hashed_token;
  if (!actionLink) {
    const errorMessage = "GoTrue returned 200 but no action_link in response";
    await db.insert(emailLogs).values({ type, recipientUserId: userId, recipientEmail: email, triggeredBy, status: "failed", errorMessage });
    return { ok: false, error: errorMessage };
  }

  const subject = authLinkSubject(linkType);
  const body = authLinkBody(linkType, actionLink);

  let emailError: string | null = null;
  try {
    await sendEmail({ to: email, subject, body, fromName: "Flextudy" });
  } catch (err: any) {
    emailError = err.message || "Email send failed";
  }

  const status = emailError ? "failed" : "sent";
  await db.insert(emailLogs).values({ type, recipientUserId: userId, recipientEmail: email, triggeredBy, status, errorMessage: emailError });
  return { ok: !emailError, error: emailError ?? undefined };
}
