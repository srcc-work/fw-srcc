import { GoTrueClient } from '@supabase/gotrue-js';
import crypto from 'crypto';
import { db } from '../../shared/db';
import { users, students, parents, parentStudentLink, parentConnectTokens, admins } from '../../shared/schema';
import { eq, and } from 'drizzle-orm';
import { verifyToken, verifyTokenRaw } from '../../shared/authMiddleware';
import { createBulkNotifications, createNotification } from '../../shared/notificationHelper';
import { enforceRateLimit, clientIp } from '../../shared/rateLimiter';
import { verifyTurnstileToken } from '../../shared/turnstile';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = new GoTrueClient({ url: `${supabaseUrl}/auth/v1`, headers: { Authorization: `Bearer ${supabaseAnonKey}`, apikey: supabaseAnonKey } });
const supabaseAdmin = supabaseServiceKey
  ? new GoTrueClient({ url: `${supabaseUrl}/auth/v1`, headers: { Authorization: `Bearer ${supabaseServiceKey}`, apikey: supabaseServiceKey } })
  : null;

async function getAdminIds(): Promise<string[]> {
  const rows = await db.select({ id: admins.id }).from(admins);
  return rows.map((r) => r.id);
}

// ──────────────────────────────────────────────────────────────────────────────
// Self-serve parent<->child connect flow ("Parental Control" QR on the student's
// own profile). Distinct from admin's manual parentStudentLink workflow — here the
// QR/token itself is the proof of relationship, so a brand-new visitor can complete
// the whole thing without any admin involvement.
// ──────────────────────────────────────────────────────────────────────────────

// Student-only: create-if-missing, idempotent. A student only ever gets ONE token
// for their whole account lifetime (unique on studentId) — regenerating isn't
// exposed anywhere, matching "non-revocable from the child side".
export async function getOrCreateParentConnectToken({ headers, cookie, set }: any) {
  try {
    const user = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!user.roles.includes('STUDENT')) {
      set.status = 403; return { success: false, error: 'Forbidden: Students only.' };
    }

    const existing = await db.select().from(parentConnectTokens)
      .where(eq(parentConnectTokens.studentId, user.id)).limit(1);

    if (existing.length > 0) {
      if (existing[0].consumedAt) {
        set.status = 400;
        return { success: false, error: 'A parent is already connected — this link cannot be reused.' };
      }
      return { success: true, token: existing[0].token, url: buildConnectUrl(existing[0].token) };
    }

    const token = crypto.randomBytes(24).toString('hex');
    await db.insert(parentConnectTokens).values({ studentId: user.id, token });
    return { success: true, token, url: buildConnectUrl(token) };
  } catch (err: any) {
    console.error('getOrCreateParentConnectToken Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

function buildConnectUrl(token: string): string {
  const base = process.env.PARENTS_APP_URL || 'https://parents.flextudy.in';
  return `${base}/child-connect-callback?token=${token}`;
}

// Student-only: drives the profile tab's "show QR" vs "show connected parent" branch.
export async function getParentConnectStatus({ headers, cookie, set }: any) {
  try {
    const user = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!user.roles.includes('STUDENT')) {
      set.status = 403; return { success: false, error: 'Forbidden: Students only.' };
    }

    const links = await db.select().from(parentStudentLink)
      .where(eq(parentStudentLink.studentId, user.id)).limit(1);
    
    if (links.length > 0) {
      const link = links[0];
      const parentUser = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, link.parentId)).limit(1);
      return { success: true, connected: true, parentName: parentUser[0]?.fullName || null };
    }

    const rows = await db.select().from(parentConnectTokens)
      .where(eq(parentConnectTokens.studentId, user.id)).limit(1);
    const row = rows[0];
    if (!row) return { success: true, connected: false, token: null, url: null };
    if (!row.consumedAt) return { success: true, connected: false, token: row.token, url: buildConnectUrl(row.token) };

    let parentName: string | null = null;
    if (row.consumedByParentId) {
      const parentUser = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, row.consumedByParentId)).limit(1);
      parentName = parentUser[0]?.fullName || null;
    }
    return { success: true, connected: true, parentName };
  } catch (err: any) {
    console.error('getParentConnectStatus Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Public (no auth) — the callback page needs to show the child's name before the
// visitor has necessarily logged in or registered. Deliberately minimal: no phone,
// address, or other sensitive fields, just enough for the visitor to recognize
// their own child and decide whether to proceed.
export async function previewParentConnectToken({ query, headers, cookie, set }: any) {
  try {
    const token = query?.token as string | undefined;
    if (!token) { set.status = 400; return { success: false, error: 'token is required.' }; }

    // Tokens are 48-hex-char random values (unguessable), but still rate-limit by
    // IP so this can't be used to script through the token space or scrape names.
    const ip = clientIp(headers);
    const rl = await enforceRateLimit({ set, ip, routeKey: 'parent-connect-preview', limit: 20, windowSeconds: 600 });
    if (rl.blocked) return rl.response;

    const rows = await db.select().from(parentConnectTokens).where(eq(parentConnectTokens.token, token)).limit(1);
    const row = rows[0];
    if (!row) { set.status = 404; return { success: false, error: 'This link is invalid.' }; }
    if (row.consumedAt) { set.status = 410; return { success: false, error: 'This link has already been used.' }; }

    const [studentUser] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, row.studentId)).limit(1);
    const [studentRow] = await db.select({ location: students.location }).from(students).where(eq(students.id, row.studentId)).limit(1);

    return {
      success: true,
      valid: true,
      child: { fullName: studentUser?.fullName || 'Student', location: studentRow?.location || null },
    };
  } catch (err: any) {
    console.error('previewParentConnectToken Error:', err);
    set.status = 500; return { success: false, error: err.message };
  }
}

// Auth required — caller must already have a session (either an existing parent
// logging in, or one just created via /auth/register-parent) by the time this is
// called. Idempotent per token: a second call after consumedAt is set is rejected,
// not silently re-linked to a different parent.
export async function completeParentConnect({ body, headers, cookie, set }: any) {
  try {
    const authUser = await verifyTokenRaw((headers['authorization'] || cookie?.auth_token?.value));
    const { token, relationship } = body as { token: string; relationship?: string };
    if (!token) { set.status = 400; return { success: false, error: 'token is required.' }; }

    const rows = await db.select().from(parentConnectTokens).where(eq(parentConnectTokens.token, token)).limit(1);
    const row = rows[0];
    if (!row) { set.status = 404; return { success: false, error: 'This link is invalid.' }; }
    if (row.consumedAt) { set.status = 410; return { success: false, error: 'This link has already been used.' }; }

    // The caller becomes a parent by virtue of completing this flow — mirrors how
    // registerStudentViaDemo's signup IS the student-role provisioning step, just
    // gated here on token possession instead of the landing page's demo form.
    const existingUserRow = await db.select({ id: users.id }).from(users).where(eq(users.id, authUser.id)).limit(1);
    if (existingUserRow.length === 0) {
      await db.insert(users).values({
        id: authUser.id,
        email: authUser.email,
        fullName: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'Parent',
      });
    }
    const existingParentRow = await db.select({ id: parents.id }).from(parents).where(eq(parents.id, authUser.id)).limit(1);
    if (existingParentRow.length === 0) {
      await db.insert(parents).values({ id: authUser.id });
    }

    const existingLink = await db.select().from(parentStudentLink)
      .where(and(eq(parentStudentLink.parentId, authUser.id), eq(parentStudentLink.studentId, row.studentId)))
      .limit(1);
    if (existingLink.length === 0) {
      await db.insert(parentStudentLink).values({
        parentId: authUser.id,
        studentId: row.studentId,
        relationship: relationship || 'Guardian',
      });
    }

    await db.update(parentConnectTokens)
      .set({ consumedAt: new Date(), consumedByParentId: authUser.id })
      .where(eq(parentConnectTokens.id, row.id));

    const parentName = authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'A parent';
    try {
      const adminIds = await getAdminIds();
      await createBulkNotifications(adminIds, {
        category: 'SYSTEM',
        type: 'AUDIT_LOG',
        title: 'Parent connected to student',
        message: `A parent connected to a student via the self-serve QR flow.`,
        metadata: { parentId: authUser.id, studentId: row.studentId },
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify admins of parent connect:', e);
    }

    try {
      await createNotification({
        userId: row.studentId,
        category: 'SYSTEM',
        type: 'PARENT_CONNECTED',
        title: 'A parent connected to your account',
        message: `${parentName} is now able to view your schedule, progress, and results.`,
        metadata: { parentId: authUser.id },
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify student of parent connect:', e);
    }

    return { success: true, studentId: row.studentId };
  } catch (err: any) {
    console.error('completeParentConnect Error:', err);
    if (err.message?.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

// Public — creates a bare parent identity (Supabase user + users/parents rows), no
// linking here. The frontend signs in with the returned credentials immediately
// after, then calls completeParentConnect with the resulting session. Applies the
// same orphan-recovery + post-commit-verification hardening as
// registerStudentViaDemo (services/auth-service/src/controllers.ts) — the same
// transaction-mode-pooler class of bug (lost commit reporting false success) applies
// here identically.
export async function registerParent({ body, headers, cookie, set }: any) {
  const password = body.password as string;
  const fullName = String(body.fullName || '').trim();
  const phone = body.phone as string | undefined;
  const email = String(body.email || '').trim().toLowerCase();
  const captchaToken = body.captchaToken as string | undefined;

  if (!email || !password || !fullName) {
    set.status = 400;
    return { success: false, error: 'Bad Request: email, password, and fullName are required.' };
  }

  const ip = clientIp(headers);
  const rl = await enforceRateLimit({ set, ip, routeKey: 'register-parent', limit: 5, windowSeconds: 600, extraKey: email });
  if (rl.blocked) return rl.response;

  let authUserId: string | null = null;
  let authUserCreatedNow = false;
  // See the matching comment in registerStudentViaDemo — null unless Supabase
  // actually issued a session (i.e. email confirmation is OFF for the project).
  let sessionToReturn: { access_token: string; refresh_token: string } | null = null;

  try {
    const existingUser = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existingUser.length > 0) {
      set.status = 400;
      return { success: false, error: 'Bad Request: User with this email is already registered. Please log in instead.' };
    }

    const { data: signUpData, error: signUpError } = await supabase.signUp({
      email,
      password,
      options: { data: { full_name: fullName, role: 'PARENT' }, captchaToken },
    });

    if (signUpError || !signUpData.user) {
      const orphanClient = new GoTrueClient({ url: `${supabaseUrl}/auth/v1`, headers: { Authorization: `Bearer ${supabaseAnonKey}`, apikey: supabaseAnonKey }, persistSession: false });
      const { data: orphanSignIn } = await orphanClient.signInWithPassword({ email, password, options: { captchaToken } as any });
      if (!orphanSignIn?.user) {
        set.status = 400;
        return { success: false, error: signUpError?.message || 'Failed to sign up user in identity provider.' };
      }
      const existingById = await db.select({ id: users.id }).from(users).where(eq(users.id, orphanSignIn.user.id)).limit(1);
      if (existingById.length > 0) {
        set.status = 400;
        return { success: false, error: 'Bad Request: User with this email is already registered. Please log in instead.' };
      }
      authUserId = orphanSignIn.user.id;
      if (orphanSignIn.session) {
        sessionToReturn = { access_token: orphanSignIn.session.access_token, refresh_token: orphanSignIn.session.refresh_token };
      }
    } else {
      authUserId = signUpData.user.id;
      authUserCreatedNow = true;
      if (signUpData.session) {
        sessionToReturn = { access_token: signUpData.session.access_token, refresh_token: signUpData.session.refresh_token };
      }
    }

    const uid: string = authUserId;
    await db.transaction(async (tx) => {
      await tx.insert(users).values({ id: uid, email, fullName });
      await tx.insert(parents).values({ id: uid, phone: phone || null });
    });

    const persisted = await db.select({ id: users.id }).from(users).where(eq(users.id, uid)).limit(1);
    if (persisted.length === 0) {
      throw new Error('Registration transaction did not persist — no users row visible after commit.');
    }

    return { success: true, user: { id: uid, email, fullName, role: 'PARENT' }, session: sessionToReturn };
  } catch (err: any) {
    console.error('registerParent Error:', err);
    if (authUserCreatedNow && authUserId && supabaseAdmin) {
      try {
        const provisionedElsewhere = await db.select({ id: users.id }).from(users).where(eq(users.id, authUserId)).limit(1);
        if (provisionedElsewhere.length === 0) {
          await supabaseAdmin.admin.deleteUser(authUserId);
        }
      } catch (cleanupErr) {
        console.error('[RegisterParent] Failed to roll back Supabase auth user:', cleanupErr);
      }
    }
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}
