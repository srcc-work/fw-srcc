import { db } from "../../shared/db";
import { emailSettings, emailLogs, users, teachers } from "../../shared/schema";
import { eq, desc } from "drizzle-orm";
import { verifyToken } from "../../shared/authMiddleware";
import { generateAuthLink } from "../../shared/email/generateAuthLink";

// ── GET /admin/email-settings ──────────────────────────────────────────────
export async function getEmailSettings({ headers, cookie, set }: any) {
  try {
    const admin = await verifyToken(headers["authorization"] || cookie?.auth_token?.value);
    if (!admin.roles.includes("ADMIN")) { set.status = 403; return { success: false, error: "Forbidden" }; }
    let rows = await db.select().from(emailSettings).limit(1);
    if (rows.length === 0) {
      await db.insert(emailSettings).values({ id: "default" }).onConflictDoNothing();
      rows = await db.select().from(emailSettings).limit(1);
    }
    return { success: true, settings: rows[0] };
  } catch (err: any) { set.status = 500; return { success: false, error: err.message }; }
}

// ── PATCH /admin/email-settings ────────────────────────────────────────────
export async function updateEmailSettings({ headers, cookie, body, set }: any) {
  try {
    const admin = await verifyToken(headers["authorization"] || cookie?.auth_token?.value);
    if (!admin.roles.includes("ADMIN")) { set.status = 403; return { success: false, error: "Forbidden" }; }
    const allowed = [
      "smtpHost","smtpPort","smtpUser","smtpSenderEmail","smtpSenderName",
      "autoConfirm","enableSignupConfirmation","enablePasswordRecovery",
      "enableMagicLink","enableEmailChange","enableInvite",
      "templateConfirm","templateRecovery","templateMagicLink","templateEmailChange","templateInvite",
    ] as const;
    const patch: Record<string, any> = {};
    for (const key of allowed) if (body[key] !== undefined) patch[key] = body[key];
    patch.updatedAt = new Date();
    patch.updatedBy = admin.id;
    await db.insert(emailSettings).values({ id: "default", ...patch }).onConflictDoUpdate({ target: emailSettings.id, set: patch });
    const updated = await db.select().from(emailSettings).limit(1);
    return { success: true, settings: updated[0] };
  } catch (err: any) { set.status = 500; return { success: false, error: err.message }; }
}

// ── GET /admin/email-logs ──────────────────────────────────────────────────
export async function getEmailLogs({ headers, cookie, query, set }: any) {
  try {
    const admin = await verifyToken(headers["authorization"] || cookie?.auth_token?.value);
    if (!admin.roles.includes("ADMIN")) { set.status = 403; return { success: false, error: "Forbidden" }; }
    const limit = Math.min(parseInt(query?.limit || "50", 10), 200);
    const rows = await db
      .select({
        id: emailLogs.id, type: emailLogs.type,
        recipientEmail: emailLogs.recipientEmail, status: emailLogs.status,
        errorMessage: emailLogs.errorMessage, sentAt: emailLogs.sentAt,
        triggeredByEmail: users.email,
      })
      .from(emailLogs)
      .leftJoin(users, eq(emailLogs.triggeredBy, users.id))
      .orderBy(desc(emailLogs.sentAt))
      .limit(limit);
    return { success: true, logs: rows };
  } catch (err: any) { set.status = 500; return { success: false, error: err.message }; }
}

// ── POST /admin/email/resend-confirmation ──────────────────────────────────
export async function resendConfirmation({ headers, cookie, body, set }: any) {
  try {
    const admin = await verifyToken(headers["authorization"] || cookie?.auth_token?.value);
    if (!admin.roles.includes("ADMIN")) { set.status = 403; return { success: false, error: "Forbidden" }; }
    const r = await generateAuthLink("signup_confirmation", body.email, body.userId || null, admin.id, "signup");
    if (!r.ok) { set.status = 502; return { success: false, error: r.error }; }
    return { success: true };
  } catch (err: any) { set.status = 500; return { success: false, error: err.message }; }
}

// ── POST /admin/email/send-password-reset ─────────────────────────────────
export async function sendPasswordReset({ headers, cookie, body, set }: any) {
  try {
    const admin = await verifyToken(headers["authorization"] || cookie?.auth_token?.value);
    if (!admin.roles.includes("ADMIN")) { set.status = 403; return { success: false, error: "Forbidden" }; }
    const r = await generateAuthLink("password_recovery", body.email, body.userId || null, admin.id, "recovery");
    if (!r.ok) { set.status = 502; return { success: false, error: r.error }; }
    return { success: true };
  } catch (err: any) { set.status = 500; return { success: false, error: err.message }; }
}

// ── POST /admin/email/invite ───────────────────────────────────────────────
export async function sendInvite({ headers, cookie, body, set }: any) {
  try {
    const admin = await verifyToken(headers["authorization"] || cookie?.auth_token?.value);
    if (!admin.roles.includes("ADMIN")) { set.status = 403; return { success: false, error: "Forbidden" }; }
    // Previously called GoTrue's admin/invite endpoint directly and marked the
    // log "sent" from the HTTP status alone - GoTrue has no SMTP configured
    // (self-hosted, see docker-compose.yml), so it never actually delivered
    // the email. generateAuthLink reads the action_link back and sends it
    // ourselves via Gmail, same as every other auth email in this file.
    const r = await generateAuthLink("invite", body.email, null, admin.id, "invite");
    if (!r.ok) { set.status = 502; return { success: false, error: r.error }; }
    return { success: true };
  } catch (err: any) { set.status = 500; return { success: false, error: err.message }; }
}

// ── POST /admin/email/bulk-resend-teacher-confirmation ─────────────────────
export async function bulkResendTeacherConfirmation({ headers, cookie, set }: any) {
  try {
    const admin = await verifyToken(headers["authorization"] || cookie?.auth_token?.value);
    if (!admin.roles.includes("ADMIN")) { set.status = 403; return { success: false, error: "Forbidden" }; }
    const unverified = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .innerJoin(teachers, eq(users.id, teachers.id))
      .where(eq(users.emailVerified, false));
    let sent = 0; let failed = 0; const errors: string[] = [];
    for (const row of unverified) {
      const r = await generateAuthLink("signup_confirmation", row.email, row.id, admin.id, "signup");
      if (r.ok) sent++; else { failed++; errors.push(`${row.email}: ${r.error}`); }
    }
    return { success: true, sent, failed, errors, total: unverified.length };
  } catch (err: any) { set.status = 500; return { success: false, error: err.message }; }
}
