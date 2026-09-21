import { db } from "../db";
import { emailLogs, emailTypeEnum } from "../schema";
import { sendEmail } from "./sendEmail";
import { isGmailConfigured } from "./gmailClient";
import { authLinkSubject, authLinkBody, type AuthLinkType } from "./templates/authLinks";

type EmailLogType = (typeof emailTypeEnum.enumValues)[number];

// The auth frontend callback URL - where Supabase Auth redirects after token
// verification. Without an explicit redirect_to, it falls back to whatever
// site_url is configured (see supabase/config.toml), which may not be the
// auth frontend at all.
const AUTH_FRONTEND_CALLBACK = process.env.AUTH_FRONTEND_URL
  ? `${process.env.AUTH_FRONTEND_URL}/auth/callback`
  : "http://localhost:3106/auth/callback";

// Calls GoTrue admin generate_link, then sends the email ourselves via Gmail.
// GoTrue's generate_link does NOT send email on its own when GoTrue has no SMTP
// configured (our self-hosted docker-compose setup) - it just returns the
// action_link in the JSON response. We must read that link and dispatch the
// email through Gmail. Used by every user-facing auth email (signup
// confirmation, password recovery, admin resend/invite) so none of them
// silently depend on GoTrue's own (unconfigured) mailer.
//
// fw-srcc stopgap (2026-09-17): this project has no Gmail creds configured
// yet (see isGmailConfigured()), so the Gmail path below silently no-ops
// into a console-only mock send - every invite/recovery email logged "sent"
// but nothing ever left the server. Until real Gmail/SMTP creds exist, fall
// back to Supabase's own hosted mailer for the two link types it can send
// natively without any SMTP config of ours: /auth/v1/invite (brand-new
// accounts) and /auth/v1/recover (existing accounts, covers "resend" for
// invites already provisioned via provisionInvitedAccount). Both actually
// deliver mail today. signup/email_change confirmation still fall through
// to the Gmail-or-mock path below - no native Supabase equivalent covers a
// custom-styled confirmation resend without also re-triggering the whole
// signup flow.
export async function generateAuthLink(
  type: EmailLogType,
  email: string,
  userId: string | null,
  triggeredBy: string | null,
  linkType: AuthLinkType,
): Promise<{ ok: boolean; error?: string; authUserId?: string }> {
  if (!isGmailConfigured() && (linkType === "invite" || linkType === "recovery")) {
    return sendViaSupabaseNativeMailer(type, email, userId, triggeredBy, linkType);
  }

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
  // GoTrue's admin/generate_link response puts the auth.users row's id at the
  // top level (resJson.id), not nested under a `user` key - confirmed live
  // 2026-09-14, the old resJson.user?.id read was always undefined, silently
  // failing every invite-based account provisioning call.
  return { ok: !emailError, error: emailError ?? undefined, authUserId: resJson.id };
}

// Uses Supabase's own hosted mailer (their default templates, not ours) -
// real delivery today with zero SMTP/Gmail config on our side. /auth/v1/invite
// both creates the auth.users row and sends the email; /auth/v1/recover is a
// public (anon-key) endpoint that emails an existing user a password-set
// link. If invite hits an email that's already registered (e.g. re-sending
// to an account provisionInvitedAccount already created earlier), fall back
// to recover so "resend" still actually delivers something.
async function sendViaSupabaseNativeMailer(
  type: EmailLogType,
  email: string,
  userId: string | null,
  triggeredBy: string | null,
  linkType: AuthLinkType,
): Promise<{ ok: boolean; error?: string; authUserId?: string }> {
  const logResult = async (status: "sent" | "failed", errorMessage: string | null, authUserId?: string) => {
    await db.insert(emailLogs).values({ type, recipientUserId: userId, recipientEmail: email, triggeredBy, status, errorMessage });
    return { ok: status === "sent", error: errorMessage ?? undefined, authUserId };
  };

  const callRecover = async () => {
    const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/recover`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: process.env.SUPABASE_ANON_KEY! },
      body: JSON.stringify({ email }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return logResult("failed", json.msg || json.error_description || "Supabase recover error");
    return logResult("sent", null);
  };

  if (linkType === "recovery") {
    return callRecover();
  }

  if (linkType === "invite") {
    const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/invite?redirect_to=${encodeURIComponent(AUTH_FRONTEND_CALLBACK)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: process.env.SUPABASE_SERVICE_ROLE_KEY! },
      body: JSON.stringify({ email }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return logResult("sent", null, json.id);
    const alreadyRegistered = res.status === 422 || /already.*registered|already.*exists/i.test(json.msg || json.error_description || "");
    if (alreadyRegistered) return callRecover();
    return logResult("failed", json.msg || json.error_description || "Supabase invite error");
  }

  return logResult("failed", `No native Supabase mailer fallback for linkType "${linkType}" - configure Gmail to send this.`);
}
