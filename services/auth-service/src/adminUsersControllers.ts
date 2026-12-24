// Admin visibility/control over GoTrue's own auth.users, so an admin never
// needs to SSH into EC2 + tunnel into RDS just to look up or act on a raw
// auth identity. Ban/suspend/reinstate already exist (controllers.ts) and
// operate on our OWN `users` table (the actual enforcement point, checked in
// authMiddleware.verifyToken on every request) - this file only adds what's
// missing: listing GoTrue's raw user list (cross-referenced with our own
// role tables so an admin can see "orphaned" auth identities with no app
// profile), and a real hard delete (GoTrue has no soft-delete concept; ours
// already does via isBanned/suspendedUntil, which is why this file doesn't
// duplicate a second ban mechanism at the GoTrue level).
import { db } from "../../shared/db";
import { users, teachers, students, admins } from "../../shared/schema";
import { eq, inArray } from "drizzle-orm";
import { verifyToken } from "../../shared/authMiddleware";
import { createAuditLog } from "../../shared/notificationHelper";
import { invalidateUserAuthCache } from "./controllers";

async function requireAdmin(headers: any, cookie: any) {
  const admin = await verifyToken(headers["authorization"] || cookie?.auth_token?.value);
  if (!admin.roles.includes("ADMIN")) {
    const err: any = new Error("Forbidden: Admin only.");
    err.forbidden = true;
    throw err;
  }
  return admin;
}

// ── GET /admin/auth-users ───────────────────────────────────────────────────
// Proxies GoTrue's own admin user list (real signup/confirmation/last-login
// data no app table has) and cross-references by id against our role tables,
// so the admin sees at a glance whether a raw auth identity actually has a
// registered profile (student/teacher/admin) or is orphaned/abandoned.
export async function listAuthUsers({ query, headers, cookie, set }: any) {
  try {
    await requireAdmin(headers, cookie);

    const page = Math.max(1, parseInt(query?.page || "1", 10));
    const perPage = Math.min(Math.max(1, parseInt(query?.perPage || "50", 10)), 200);

    const gotrueRes = await fetch(
      `${process.env.SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
          apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
        },
      },
    );
    const gotrueData = await gotrueRes.json().catch(() => ({}));
    if (!gotrueRes.ok) {
      set.status = 502;
      return { success: false, error: gotrueData.msg || "GoTrue error" };
    }

    const gotrueUsers: any[] = gotrueData.users || [];
    const ids = gotrueUsers.map((u) => u.id);

    const [appUsers, teacherRows, studentRows, adminRows] = ids.length
      ? await Promise.all([
          db.select({ id: users.id, isBanned: users.isBanned, suspendedUntil: users.suspendedUntil, fullName: users.fullName }).from(users).where(inArray(users.id, ids)),
          db.select({ id: teachers.id }).from(teachers).where(inArray(teachers.id, ids)),
          db.select({ id: students.id }).from(students).where(inArray(students.id, ids)),
          db.select({ id: admins.id }).from(admins).where(inArray(admins.id, ids)),
        ])
      : [[], [], [], []];

    const appUserById = new Map(appUsers.map((u) => [u.id, u]));
    const teacherIds = new Set(teacherRows.map((r) => r.id));
    const studentIds = new Set(studentRows.map((r) => r.id));
    const adminIds = new Set(adminRows.map((r) => r.id));

    const merged = gotrueUsers.map((u) => {
      const appUser = appUserById.get(u.id);
      const roles: string[] = [];
      if (teacherIds.has(u.id)) roles.push("TEACHER");
      if (studentIds.has(u.id)) roles.push("STUDENT");
      if (adminIds.has(u.id)) roles.push("ADMIN");
      return {
        id: u.id,
        email: u.email,
        fullName: appUser?.fullName || u.user_metadata?.full_name || null,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at,
        emailConfirmedAt: u.email_confirmed_at,
        hasAppProfile: !!appUser,
        roles,
        isBanned: appUser?.isBanned ?? false,
        suspendedUntil: appUser?.suspendedUntil ?? null,
      };
    });

    return {
      success: true,
      users: merged,
      page,
      perPage,
      // GoTrue's admin/users list doesn't return a total count directly;
      // the frontend uses "got a full page back" as the has-next-page signal.
      hasMore: gotrueUsers.length === perPage,
    };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith("Unauthorized:")) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

// ── DELETE /admin/auth-users/:id ────────────────────────────────────────────
// Hard delete - no undo. Requires body.confirm === true as a second gate
// beyond the frontend's own confirm modal, since this is the one truly
// irreversible action in this file (ban/suspend already have reinstateUser).
// Deletes the GoTrue identity first (the thing actually granting login),
// then our own `users` row -- schema.ts's FK onDelete rules cascade or
// null-out everything referencing it (students/teachers/parents/admins,
// enrollments, etc). If the GoTrue call succeeds but the DB delete fails,
// the account is already locked out (can't log in) even though app data
// remains -- reported clearly rather than silently swallowed either way.
export async function deleteAuthUser({ params, body, headers, cookie, set }: any) {
  try {
    const admin = await requireAdmin(headers, cookie);
    if (body?.confirm !== true) {
      set.status = 400;
      return { success: false, error: "Confirmation required." };
    }
    if (params.id === admin.id) {
      set.status = 400;
      return { success: false, error: "You cannot delete your own account." };
    }

    const targetRows = await db.select({ fullName: users.fullName, email: users.email }).from(users).where(eq(users.id, params.id)).limit(1);
    const target = targetRows[0];

    const gotrueRes = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users/${params.id}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
      },
    });
    if (!gotrueRes.ok && gotrueRes.status !== 404) {
      const errData = await gotrueRes.json().catch(() => ({}));
      set.status = 502;
      return { success: false, error: errData.msg || "Failed to delete auth identity." };
    }

    let dbDeleted = false;
    try {
      const deleted = await db.delete(users).where(eq(users.id, params.id)).returning({ id: users.id });
      dbDeleted = deleted.length > 0;
    } catch (dbErr: any) {
      console.error(`[AdminUsers] GoTrue identity ${params.id} deleted but app-data delete failed:`, dbErr);
      await createAuditLog("USER_DELETED", `Admin deleted auth identity ${target?.email || params.id} (app data delete failed: ${dbErr.message}).`, admin.id, { targetUserId: params.id });
      return { success: true, dbDeleted: false, warning: "Auth identity deleted, but app data delete failed - see server logs." };
    }

    await createAuditLog("USER_DELETED", `Admin deleted ${target?.fullName || target?.email || params.id}.`, admin.id, { targetUserId: params.id, email: target?.email });
    return { success: true, dbDeleted };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith("Unauthorized:")) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

// ── DELETE /admin/users/:id ─────────────────────────────────────────────────
// Soft delete - the student/teacher/parent-facing "Delete" action (ModerationMenu).
// Unlike deleteAuthUser above, the `users` row survives (recordings/classes/chat/
// exams/etc keep a valid FK target, and classes.teacherId is onDelete:'restrict'
// so a real delete would fail once a teacher has taught a class anyway). GoTrue
// identity IS hard-deleted though - kills login immediately and, combined with
// rewriting `email` to a freed placeholder, frees the original address for a
// brand-new signup right away (see users_email_unique_active partial index).
export async function deleteUser({ params, body, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers["authorization"] || cookie?.auth_token?.value));
    if (!admin.roles.includes("ADMIN")) {
      set.status = 403;
      return { success: false, error: "Forbidden: Admin only." };
    }
    if (body?.confirm !== true) {
      set.status = 400;
      return { success: false, error: "Confirmation required." };
    }
    if (params.id === admin.id) {
      set.status = 400;
      return { success: false, error: "You cannot delete your own account." };
    }

    const targetRows = await db.select({ fullName: users.fullName, email: users.email, deletedAt: users.deletedAt })
      .from(users).where(eq(users.id, params.id)).limit(1);
    const target = targetRows[0];
    if (!target) {
      set.status = 404;
      return { success: false, error: "User not found." };
    }
    if (target.deletedAt) {
      set.status = 400;
      return { success: false, error: "User is already deleted." };
    }

    const gotrueRes = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users/${params.id}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
      },
    });
    if (!gotrueRes.ok && gotrueRes.status !== 404) {
      const errData = await gotrueRes.json().catch(() => ({}));
      set.status = 502;
      return { success: false, error: errData.msg || "Failed to delete auth identity." };
    }

    const now = new Date();
    const freedEmail = `deleted+${params.id}@deleted.srcc.internal`;
    const updated = await db.update(users)
      .set({
        email: freedEmail,
        emailAtDeletion: target.email,
        deletedAt: now,
        deletedBy: admin.id,
        statusReason: body?.reason || null,
        statusChangedBy: admin.id,
        statusChangedAt: now,
      })
      .where(eq(users.id, params.id))
      .returning();

    await invalidateUserAuthCache(params.id);

    await createAuditLog("USER_DELETED", `Admin deleted ${target.fullName || target.email}${body?.reason ? ` - ${body.reason}` : ""}.`, admin.id, { targetUserId: params.id, email: target.email, reason: body?.reason });
    return { success: true, user: updated[0] };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith("Unauthorized:")) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

// ── POST /admin/users/:id/reset-two-step ────────────────────────────────────
// For someone who lost the phone with their authenticator app. They can then
// sign in with just their password and set it up again.
export async function resetTwoStep({ params, headers, cookie, set }: any) {
  try {
    const admin = await requireAdmin(headers, cookie);
    const [target] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, params.id)).limit(1);
    if (!target) { set.status = 404; return { success: false, error: "User not found." }; }
    const call = async (path: string, method = "GET") => {
      const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users/${params.id}/factors${path}`, {
        method, headers: { Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: process.env.SUPABASE_SERVICE_ROLE_KEY! },
      });
      if (!res.ok) throw new Error("The sign-in service did not accept this. Please try again.");
      return res.json().catch(() => null);
    };
    const factors: { id: string }[] = (await call("")) ?? [];
    for (const f of factors) await call(`/${f.id}`, "DELETE");
    if (factors.length === 0) return { success: true, removed: 0 };
    await invalidateUserAuthCache(params.id);
    await createAuditLog("SYSTEM_EVENT", `Admin turned off two-step sign-in for ${target.fullName}.`, admin.id, { targetUserId: params.id });
    return { success: true, removed: factors.length };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith("Unauthorized:")) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 502;
    return { success: false, error: err.message };
  }
}

// ── POST /admin/auth-users/:id/confirm-email ────────────────────────────────
// Manually mark a stuck signup as confirmed (GoTrue never delivered/user
// never clicked the confirmation link) without needing DB/GoTrue console
// access.
export async function confirmAuthUserEmail({ params, headers, cookie, set }: any) {
  try {
    const admin = await requireAdmin(headers, cookie);
    const gotrueRes = await fetch(`${process.env.SUPABASE_URL}/auth/v1/admin/users/${params.id}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email_confirm: true }),
    });
    const data = await gotrueRes.json().catch(() => ({}));
    if (!gotrueRes.ok) {
      set.status = 502;
      return { success: false, error: data.msg || "Failed to confirm email." };
    }
    await createAuditLog("USER_EMAIL_CONFIRMED", `Admin manually confirmed email for ${data.email || params.id}.`, admin.id, { targetUserId: params.id });
    return { success: true };
  } catch (err: any) {
    if (err.forbidden) { set.status = 403; return { success: false, error: err.message }; }
    if (err.message?.startsWith("Unauthorized:")) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}
