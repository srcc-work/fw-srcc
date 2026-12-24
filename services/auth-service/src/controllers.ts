import { GoTrueClient } from '@supabase/gotrue-js';
import { db } from '../../shared/db';
import { users, students, teachers, admins, auditLogs, auditLogActionEnum } from '../../shared/schema';
import { eq, and, asc, count, desc, ilike, inArray, or } from 'drizzle-orm';
import { oneOf, paging, route, searchPattern } from '../../shared/http';
import { verifyToken, verifyTokenRaw } from '../../shared/authMiddleware';
import { delCache } from '../../shared/redis';
import { createAuditLog, createBulkNotifications, createNotification } from '../../shared/notificationHelper';
import { enforceRateLimit, clientIp } from '../../shared/rateLimiter';
import { generateUploadUrl, signRecordingUrl, signAvatarUrls } from '../../shared/storageUrl';
import { generateAuthLink } from '../../shared/email/generateAuthLink';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Auth Service FATAL: Supabase URL or Anon Key is missing.');
}

const supabase = new GoTrueClient({ url: `${supabaseUrl}/auth/v1`, headers: { Authorization: `Bearer ${supabaseAnonKey}`, apikey: supabaseAnonKey } });
// Admin client for privileged operations (setting user metadata server-side)
const supabaseAdmin = supabaseServiceKey
  ? new GoTrueClient({ url: `${supabaseUrl}/auth/v1`, headers: { Authorization: `Bearer ${supabaseServiceKey}`, apikey: supabaseServiceKey }, persistSession: false })
  : null;

/**
 * Activate portal session: called by each frontend portal on startup.
 * Sets the per-portal role field in user_metadata (e.g. admin_role, host_role, learn_role)
 * using the Supabase Admin SDK so it never conflicts with other portals.
 * The Origin header determines which portal is activating.
 */
export async function activatePortalSession({ headers, cookie, set }: any) {
  try {
    const authUser = await verifyTokenRaw((headers['authorization'] || cookie?.auth_token?.value));
    const origin = (headers['origin'] || headers['referer'] || '').toLowerCase();

    // Determine portal from origin
    let portalKey: string | null = null;
    let expectedRole: string | null = null;
    if (origin.includes(':3109') || origin.includes('admin.') || origin.includes('admin-')) { portalKey = 'admin_role'; expectedRole = 'ADMIN'; }
    else if (origin.includes(':3107') || origin.includes('teach.') || origin.includes('teach-')) { portalKey = 'host_role'; expectedRole = 'TEACHER'; }
    else if (origin.includes(':3108') || origin.includes('class.') || origin.includes('class-')) { portalKey = 'learn_role'; expectedRole = 'STUDENT'; }

    if (!portalKey || !expectedRole) {
      set.status = 400;
      return { success: false, error: 'Cannot determine portal from request origin.' };
    }

    // Evaluation-class shadow "teacher" (createEvaluationBatch) only ever gets
    // a `users` row, never a `teachers` row - it's a teacher applicant, not a
    // real teacher, and the eval JWT was already minted server-side by an
    // admin asserting roles:['TEACHER']. The cross-check below would 403 this
    // every time otherwise. There's no real GoTrue user_metadata to update
    // either (no auth.users row behind this id), so just short-circuit here.
    if (authUser.isEvaluation) {
      if (expectedRole !== 'TEACHER') {
        set.status = 403;
        return { success: false, error: 'Evaluation sessions may only activate the host portal.' };
      }
      return { success: true, portalRole: expectedRole, portalKey };
    }

    // Cross-verify the user actually has this role in DB
    let roleTable: any;
    if (expectedRole === 'ADMIN') roleTable = admins;
    else if (expectedRole === 'TEACHER') roleTable = teachers;
    else roleTable = students;

    const roleRecord = await db.select({ id: roleTable.id }).from(roleTable).where(eq(roleTable.id, authUser.id)).limit(1);
    if (roleRecord.length === 0) {
      set.status = 403;
      return { success: false, error: `You do not have a ${expectedRole} profile. Complete registration first.` };
    }

    // Set the portal-specific role in user_metadata via Admin SDK (non-conflicting with other portals)
    if (supabaseAdmin) {
      await supabaseAdmin.admin.updateUserById(authUser.id, {
        user_metadata: {
          ...authUser.user_metadata,
          [portalKey]: expectedRole,
        }
      });
    } else {
      // Fallback: use user's own token (less reliable but works without service key)
      const token = (headers['authorization'] || cookie?.auth_token?.value).split(' ')[1];
      const userClient = new GoTrueClient({ url: `${supabaseUrl}/auth/v1`!, headers: { Authorization: `Bearer ${supabaseAnonKey!}`, apikey: supabaseAnonKey! }, persistSession: false });
      await userClient.setSession({ access_token: token, refresh_token: '' });
      await userClient.updateUser({ data: { [portalKey]: expectedRole } });
    }

    return { success: true, portalRole: expectedRole, portalKey };
  } catch (err: any) {
    set.status = 500;
    return { success: false, error: err.message };
  }
}


/**
 * Public forgot-password. Self-hosted GoTrue (see docker-compose.yml) has no
 * SMTP configured, so calling supabase.auth.resetPasswordForEmail() directly
 * from the frontend (the old AuthForm.tsx behavior) hits GoTrue's /recover
 * endpoint, which silently can't deliver anything. Routes through the same
 * admin generate_link + Gmail-send pattern already used for admin-triggered
 * auth emails (see emailSettingsControllers.ts's generateAuthLink helper).
 * Always returns success regardless of whether the email exists, so this
 * can't be used to enumerate registered accounts.
 */
export async function forgotPassword({ body, headers, set }: any) {
  try {
    const email = String(body?.email || '').trim().toLowerCase();
    if (!email) {
      set.status = 400;
      return { success: false, error: 'Bad Request: email is required.' };
    }

    const ip = clientIp(headers);
    const rl = await enforceRateLimit({ set, ip, routeKey: 'forgot-password', limit: 5, windowSeconds: 600, extraKey: email });
    if (rl.blocked) return rl.response;

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      const r = await generateAuthLink('password_recovery', email, existing[0].id, null, 'recovery');
      if (!r.ok) console.warn(`[ForgotPassword] Failed to send recovery email to ${email}: ${r.error}`);
    }

    return { success: true };
  } catch (err: any) {
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

export async function getMe({ headers, cookie, set }: any) {
  const authHeader = (headers['authorization'] || cookie?.auth_token?.value);
  try {
    const user = await verifyToken(authHeader);

    // phone/location/preferredLanguage live on the role-specific table, not `users`
    // - profile edit forms need these to prefill, otherwise saving with an unloaded
    // (blank) field would overwrite the real value.
    let profile: { phone: string | null; location: string | null; preferredLanguage: string | null } | null = null;
    if (user.activeRole === 'STUDENT') {
      const rows = await db.select({ phone: students.phone, location: students.location, preferredLanguage: students.preferredLanguage }).from(students).where(eq(students.id, user.id)).limit(1);
      profile = rows[0] || null;
    } else if (user.activeRole === 'TEACHER') {
      const rows = await db.select({
        phone: teachers.phone,
        location: teachers.location,
        preferredLanguage: teachers.preferredLanguage,
        qualification: teachers.qualification,
        yearsExperience: teachers.yearsExperience,
        subjectsTaught: teachers.subjectsTaught,
        bio: teachers.bio,
        verified: teachers.verified,
      }).from(teachers).where(eq(teachers.id, user.id)).limit(1);
      profile = rows[0] || null;
    }

    // Bucket is private (see storageUrl.ts) - the stored value is never
    // directly loadable, always re-signed on read, same as class notes.
    const avatarRow = await db.select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, user.id)).limit(1);
    const avatarUrl = await signRecordingUrl(avatarRow[0]?.avatarUrl);

    return {
      success: true,
      user: { ...user, avatarUrl },
      profile,
    };
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message || 'Unauthorized' };
  }
}

export async function generateAvatarUploadUrl({ headers, cookie, body, set }: any) {
  try {
    await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message || 'Unauthorized' };
  }

  const { fileName } = body;
  if (!fileName) {
    set.status = 400;
    return { success: false, error: 'fileName is required.' };
  }

  const uploadData = await generateUploadUrl(fileName, 'avatars');
  if (!uploadData) {
    set.status = 500;
    return { success: false, error: 'Failed to generate upload URL' };
  }

  return { success: true, ...uploadData };
}

export async function setAvatar({ headers, cookie, body, set }: any) {
  let user;
  try {
    user = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message || 'Unauthorized' };
  }

  const { avatarUrl } = body;
  if (!avatarUrl) {
    set.status = 400;
    return { success: false, error: 'avatarUrl is required.' };
  }

  await db.update(users).set({ avatarUrl }).where(eq(users.id, user.id));

  const signed = await signRecordingUrl(avatarUrl);
  return { success: true, avatarUrl: signed };
}

export async function completeProfile({ body, headers, cookie, set }: any) {
  const authHeader = (headers['authorization'] || cookie?.auth_token?.value);
  try {
    const authUser = await verifyTokenRaw(authHeader);
    const { role, phone, location, preferredLanguage } = body;

    if (role === 'ADMIN') {
      set.status = 400;
      return { success: false, error: 'Cannot sign up as ADMIN.' };
    }

    const existingUserList = await db.select().from(users).where(eq(users.id, authUser.id)).limit(1);
    const userExists = existingUserList.length > 0;

    let hasRoleProfile = false;
    if (userExists) {
      if (role === 'STUDENT') {
        const res = await db.select().from(students).where(eq(students.id, authUser.id)).limit(1);
        hasRoleProfile = res.length > 0;
      } else if (role === 'TEACHER') {
        const res = await db.select().from(teachers).where(eq(teachers.id, authUser.id)).limit(1);
        hasRoleProfile = res.length > 0;
      }
    }

    // TEACHER accounts are not self-serve (see CLAUDE.md) -- provisioned
    // only via admin approval / manual conversion. This must block regardless
    // of isSwitchRequest: that flag was only ever set by the one caller of this
    // endpoint (auth/callback's role-switch flow), but the endpoint itself is
    // reachable directly by anyone with a valid session, and without this
    // unconditional check a raw API call with `role: 'TEACHER'` and no
    // isSwitchRequest would silently create a real teachers row for any
    // authenticated user, regardless of what the frontend actually sends.
    if (!hasRoleProfile && role === 'TEACHER') {
      set.status = 400;
      return { success: false, error: 'Profile not found. Please complete profile first.' };
    }
    if (!hasRoleProfile && body.isSwitchRequest) {
      set.status = 400;
      return { success: false, error: 'Profile not found. Please complete profile first.' };
    }

    const result = await db.transaction(async (tx) => {
      if (!userExists) {
        await tx.insert(users).values({
          id: authUser.id,
          email: authUser.email,
          fullName: authUser.user_metadata?.full_name || authUser.email.split('@')[0]
        });
      }

      if (!hasRoleProfile) {
        if (role === 'STUDENT') {
          await tx.insert(students).values({ id: authUser.id, phone, location, preferredLanguage });
        } else if (role === 'TEACHER') {
          await tx.insert(teachers).values({ id: authUser.id, phone, location, preferredLanguage });
        }
      }

      return authUser;
    });

    // Always update the active role in the JWT so they log into the selected dashboard
    // authHeader may be "Bearer <jwt>" (Authorization header) or a bare JWT (cookie).
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
    const cacheKey = `auth:token:${token.slice(-30)}`;
    const rolesCacheKey = `user:roles:${authUser.id}`;
    try {
      await delCache(cacheKey);
      await delCache(rolesCacheKey);
    } catch (err) {
      console.warn('[Redis] Failed to invalidate cache:', err);
    }

    const userClient = new GoTrueClient({ url: `${process.env.SUPABASE_URL}/auth/v1`, headers: { Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY!}`, apikey: process.env.SUPABASE_ANON_KEY! }, persistSession: false });
    
    // Authenticate the client with the user's token so updateUser works
    await userClient.setSession({ access_token: token, refresh_token: '' });
    await userClient.updateUser({ data: { role } }); // Supabase still uses custom metadata

    return { success: true, user: result, message: hasRoleProfile ? 'Switched to existing profile' : 'Profile completed' };

  } catch (err: any) {
    set.status = 500;
    return { success: false, error: `Server Error: ${err.message}` };
  }
}

export async function updateProfile({ body, headers, cookie, set }: any) {
  const authHeader = (headers['authorization'] || cookie?.auth_token?.value);
  try {
    const authUser = await verifyTokenRaw(authHeader);
    const { fullName, phone, location, preferredLanguage, role, qualification, yearsExperience, subjectsTaught, bio } = body; // role specifies which profile is being updated

    const result = await db.transaction(async (tx) => {
      // 1. Update main users table
      const [updatedUser] = await tx.update(users)
        .set({ fullName: fullName })
        .where(eq(users.id, authUser.id))
        .returning();

      // 2. Update role-specific table based on what they are currently viewing as
      if (role === 'STUDENT') {
        await tx.update(students).set({ phone, location, preferredLanguage }).where(eq(students.id, authUser.id));
      } else if (role === 'TEACHER') {
        await tx.update(teachers).set({
          phone,
          location,
          preferredLanguage,
          qualification,
          yearsExperience: yearsExperience !== undefined ? Number(yearsExperience) || null : undefined,
          subjectsTaught: subjectsTaught !== undefined ? JSON.stringify(subjectsTaught || []) : undefined,
          bio,
        }).where(eq(teachers.id, authUser.id));
      }

      return updatedUser;
    });

    // 3. Sync with Supabase Auth Metadata
    // authHeader may be "Bearer <jwt>" (Authorization header) or a bare JWT (cookie).
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
    const cacheKey = `auth:token:${token.slice(-30)}`;
    const rolesCacheKey = `user:roles:${authUser.id}`;
    try {
      await delCache(cacheKey);
      await delCache(rolesCacheKey);
    } catch (err) {
      console.warn('[Redis] Failed to invalidate cache:', err);
    }

    const userClient = new GoTrueClient({ url: `${process.env.SUPABASE_URL}/auth/v1`, headers: { Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY!}`, apikey: process.env.SUPABASE_ANON_KEY! }, persistSession: false });
    
    await userClient.setSession({ access_token: token, refresh_token: '' });
    await userClient.updateUser({ data: { full_name: fullName } });

    return { success: true, user: result, message: 'Profile updated successfully' };
  } catch (err: any) {
    console.error('Update Profile Error:', err);
    set.status = 500;
    return { success: false, error: `Server Error: ${err.message}` };
  }
}

export async function getUserById({ params, headers, cookie, set }: any) {
  try {
    await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    const { id } = params;

    const user = await db.select({
      id: users.id,
      fullName: users.fullName,
      email: users.email
    }).from(users).where(eq(users.id, id)).limit(1);

    if (user.length === 0) {
      set.status = 404;
      return { success: false, error: 'User not found' };
    }

    return { success: true, user: user[0] };
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message };
  }
}

export const getAuditLogs = route(['ADMIN'], async ({ query }) => {
  const { limit, offset } = paging(query, 50);
  const like = searchPattern(query.q);
  const base = like ? or(ilike(auditLogs.message, like), ilike(users.fullName, like), ilike(users.email, like)) : undefined;
  const actions = auditLogActionEnum.enumValues;
  const where = and(base, query.action ? eq(auditLogs.action, oneOf(query.action, actions, 'Event')) : undefined);
  const [logs, [{ n }], byAction] = await Promise.all([
    db.select({
      id: auditLogs.id, action: auditLogs.action, message: auditLogs.message, metadata: auditLogs.metadata, createdAt: auditLogs.createdAt,
      userId: auditLogs.userId, userEmail: users.email, userFullName: users.fullName,
    }).from(auditLogs).leftJoin(users, eq(auditLogs.userId, users.id)).where(where).orderBy(desc(auditLogs.createdAt), asc(auditLogs.id)).limit(limit).offset(offset),
    db.select({ n: count() }).from(auditLogs).leftJoin(users, eq(auditLogs.userId, users.id)).where(where),
    db.select({ action: auditLogs.action, n: count() }).from(auditLogs).leftJoin(users, eq(auditLogs.userId, users.id)).where(base).groupBy(auditLogs.action),
  ]);
  return { logs, total: Number(n), actionCounts: Object.fromEntries(byAction.map((a) => [a.action, Number(a.n)])) };
});

export async function verifyAdmin({ headers, cookie, set }: any) {
  try {
    const user = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!user.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'User is not an admin' };
    }
    return { success: true };
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message };
  }
}


// createEvaluationBatch/createEvaluationSession/getEvaluationInfo were the
// remaining tail of the "Teach With Us" application-evaluation flow - they
// scheduled a trial class for a teacher_applications row. That table (and
// the rest of that feature) was already deleted in this same removal pass;
// these three had no viable "minimal fix" since there's no longer any
// applicant record to source fullName/email/id from. Deleted along with
// their routes in index.ts.

// ──────────────────────────────────────────────────────────────────────────────
// Platform-wide account moderation (admin-only) - distinct from Phase 8's
// course/batch-level teacher-initiated restrictions (course_restrictions table).
// Enforced centrally in authMiddleware.verifyToken(), so a banned/suspended
// user is blocked on every request across every service, not just here.
// ──────────────────────────────────────────────────────────────────────────────

export async function invalidateUserAuthCache(userId: string) {
  try {
    const rolesCacheKey = `user:roles:${userId}`;
    await delCache(rolesCacheKey);
  } catch (e) {
    console.warn('[Redis] Failed to invalidate roles cache:', e);
  }
}

export async function suspendUser({ params, body, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Admin only.' };
    }
    const { until, reason } = body;
    if (!until) {
      set.status = 400;
      return { success: false, error: 'A suspension end date/time is required.' };
    }

    const updated = await db.update(users)
      .set({
        suspendedUntil: new Date(until),
        statusReason: reason || null,
        statusChangedBy: admin.id,
        statusChangedAt: new Date(),
      })
      .where(eq(users.id, params.id))
      .returning();

    if (updated.length === 0) {
      set.status = 404;
      return { success: false, error: 'User not found.' };
    }

    await invalidateUserAuthCache(params.id);

    try {
      await createAuditLog('USER_SUSPENDED', `Admin suspended ${updated[0].fullName} until ${updated[0].suspendedUntil?.toISOString()}${reason ? ` - ${reason}` : ''}.`, admin.id, { targetUserId: params.id, until, reason });
      await createNotification({
        userId: params.id,
        category: 'SYSTEM',
        type: 'ACCOUNT_SUSPENDED',
        title: 'Account suspended',
        message: `Your account has been suspended until ${new Date(until).toLocaleString()}.${reason ? ` Reason: ${reason}` : ''}`,
        metadata: { until, reason },
        email: true,
      });
    } catch (e) {
      console.warn('[Notify] Failed to log/notify suspension:', e);
    }

    return { success: true, user: updated[0] };
  } catch (err: any) {
    console.error('suspendUser Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

export async function banUser({ params, body, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Admin only.' };
    }
    const { reason } = body || {};

    const updated = await db.update(users)
      .set({
        isBanned: true,
        statusReason: reason || null,
        statusChangedBy: admin.id,
        statusChangedAt: new Date(),
      })
      .where(eq(users.id, params.id))
      .returning();

    if (updated.length === 0) {
      set.status = 404;
      return { success: false, error: 'User not found.' };
    }

    await invalidateUserAuthCache(params.id);

    try {
      await createAuditLog('USER_BANNED', `Admin banned ${updated[0].fullName}${reason ? ` - ${reason}` : ''}.`, admin.id, { targetUserId: params.id, reason });
      await createNotification({
        userId: params.id,
        category: 'SYSTEM',
        type: 'ACCOUNT_BANNED',
        title: 'Account banned',
        message: `Your account has been banned.${reason ? ` Reason: ${reason}` : ''} Contact support for assistance.`,
        metadata: { reason },
        email: true,
      });
    } catch (e) {
      console.warn('[Notify] Failed to log/notify ban:', e);
    }

    return { success: true, user: updated[0] };
  } catch (err: any) {
    console.error('banUser Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

export async function reinstateUser({ params, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Admin only.' };
    }

    const updated = await db.update(users)
      .set({
        isBanned: false,
        suspendedUntil: null,
        statusReason: null,
        statusChangedBy: admin.id,
        statusChangedAt: new Date(),
      })
      .where(eq(users.id, params.id))
      .returning();

    if (updated.length === 0) {
      set.status = 404;
      return { success: false, error: 'User not found.' };
    }

    await invalidateUserAuthCache(params.id);

    try {
      await createAuditLog('USER_REINSTATED', `Admin reinstated ${updated[0].fullName}.`, admin.id, { targetUserId: params.id });
      await createNotification({
        userId: params.id,
        category: 'SYSTEM',
        type: 'ACCOUNT_REINSTATED',
        title: 'Account reinstated',
        message: 'Your account access has been restored.',
        email: true,
      });
    } catch (e) {
      console.warn('[Notify] Failed to log/notify reinstatement:', e);
    }

    return { success: true, user: updated[0] };
  } catch (err: any) {
    console.error('reinstateUser Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

