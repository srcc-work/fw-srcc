import { GoTrueClient } from '@supabase/gotrue-js';
import { db } from '../../shared/db';
import { users, parentStudentLink, students, teachers, parents, admins, auditLogs, studentPreferences, studentSubjectSlots, studentRequests, teacherApplications, batches, classes } from '../../shared/schema';
import { eq, and, desc, inArray, isNull } from 'drizzle-orm';
import { verifyToken, verifyTokenRaw } from '../../shared/authMiddleware';
import { delCache } from '../../shared/redis';
import jwt from 'jsonwebtoken';
import { createAuditLog, createBulkNotifications, createNotification } from '../../shared/notificationHelper';
import { enforceRateLimit, clientIp } from '../../shared/rateLimiter';
import { verifyTurnstileToken } from '../../shared/turnstile';
import { generateUploadUrl, signRecordingUrl, signAvatarUrls } from '../../shared/storageUrl';
import { generateAuthLink } from '../../shared/email/generateAuthLink';
import { evaluationInviteBody, EVALUATION_INVITE_TITLE } from '../../shared/email/templates/evaluationInvite';

// qualification/gradeRange/boards/medium/language on teacher_applications used to be
// single free-text columns; the Teach With Us form now multi-selects each of these, so
// they're stored as JSON arrays like subjects/preferredTimeSlots already were. Parses
// either shape so applications submitted before this change still display correctly
// (a bare "B.Ed" becomes ["B.Ed"] instead of failing to parse).
function parseMultiValue(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    return [String(parsed)];
  } catch {
    return [raw];
  }
}

async function getAdminIds(): Promise<string[]> {
  const rows = await db.select({ id: admins.id }).from(admins);
  return rows.map(r => r.id);
}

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
    if (origin.includes(':3009') || origin.includes('admin.') || origin.includes('admin-')) { portalKey = 'admin_role'; expectedRole = 'ADMIN'; }
    else if (origin.includes(':3007') || origin.includes('host.') || origin.includes('host-')) { portalKey = 'host_role'; expectedRole = 'TEACHER'; }
    else if (origin.includes(':3008') || origin.includes('learn.') || origin.includes('learn-')) { portalKey = 'learn_role'; expectedRole = 'STUDENT'; }
    else if (origin.includes(':3016') || origin.includes('parent.') || origin.includes('parent-') || origin.includes('parents.') || origin.includes('parents-')) { portalKey = 'parent_role'; expectedRole = 'PARENT'; }

    if (!portalKey || !expectedRole) {
      set.status = 400;
      return { success: false, error: 'Cannot determine portal from request origin.' };
    }

    // Evaluation-class shadow "teacher" (createEvaluationBatch) only ever gets
    // a `users` row, never a `teachers` row — it's a teacher applicant, not a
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
    else if (expectedRole === 'PARENT') roleTable = parents;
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

/**
 * Student-only signup ("Book a Demo" on the landing page). Replaces the old generic
 * multi-role signup — teacher/parent/admin accounts are provisioned some other way now.
 * Collects the full demo-booking profile up front and feeds it straight into the existing
 * admin-matching pipeline (studentPreferences -> studentSubjectSlots -> studentRequests),
 * the same tables preferenceControllers.ts writes to from the learn dashboard.
 */
export async function registerStudentViaDemo({ body, headers, cookie, set }: any) {
  const {
    password, fullName, captchaToken,
    gender, grade, boardPreferred, city, studentContact,
    parentName, parentPhone, subjects, demoTimeSlot, batchSize,
  } = body;
  // Supabase treats emails case-insensitively; our users.email check is exact-match.
  // Normalize up front so "Anand@Gmail.com" can't slip past the duplicate check and
  // then collide with the existing lowercase auth user.
  const email = String(body.email || '').trim().toLowerCase();

  if (!email || !password) {
    set.status = 400;
    return { success: false, error: 'Bad Request: email and password are required.' };
  }
  if (!Array.isArray(subjects) || subjects.length === 0) {
    set.status = 400;
    return { success: false, error: 'Bad Request: At least one subject is required.' };
  }

  const ip = clientIp(headers);
  // 5 signups per IP and 5 per target email per 10 minutes — generous for a real
  // demo-booking flow, tight enough to make scripted account creation pointless.
  const rl = await enforceRateLimit({ set, ip, routeKey: 'register-student', limit: 5, windowSeconds: 600, extraKey: email });
  if (rl.blocked) return rl.response;

  let authUserId: string | null = null;
  // Track whether THIS request created the Supabase auth user, so the failure
  // path below only deletes what it created (never a pre-existing account).
  let authUserCreatedNow = false;
  // Supabase only issues a session immediately when email confirmation is OFF
  // for the project — when it's ON (the whole point of this feature), signUp
  // returns session: null and this stays null, telling the frontend to show
  // "check your email" instead of attempting to establish a session.
  let sessionToReturn: { access_token: string; refresh_token: string } | null = null;

  try {
    // 1. Check if user already exists in Drizzle database
    const existingUser = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existingUser.length > 0) {
      set.status = 400;
      return { success: false, error: 'Bad Request: User with this email is already registered.' };
    }

    // 2. Register user with Supabase Auth
    const { data: signUpData, error: signUpError } = await supabase.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role: 'STUDENT',
        },
        // Verified by Supabase itself server-side against the secret key configured
        // in the dashboard's Attack Protection settings — not re-verified here, that
        // would just be checking the same token against the same Cloudflare API twice.
        captchaToken,
      }
    });

    if (signUpError || !signUpData.user) {
      // Orphan recovery: step 1 already proved there is no `users` row for this
      // email, so a "User already registered" here means a previous registration
      // created the Supabase auth user but its DB transaction never persisted
      // (this happened in production — the account was left permanently locked:
      // login worked, every backend call failed with "profile not registered").
      // If the caller can sign in with the password they just supplied, they own
      // that orphaned auth user — adopt it and finish provisioning the DB rows.
      const orphanClient = new GoTrueClient({ url: `${supabaseUrl}/auth/v1`!, headers: { Authorization: `Bearer ${supabaseAnonKey!}`, apikey: supabaseAnonKey! }, persistSession: false });
      const { data: orphanSignIn } = await orphanClient.signInWithPassword({ email, password, options: { captchaToken } as any });
      if (!orphanSignIn?.user) {
        set.status = 400;
        return { success: false, error: signUpError?.message || 'Failed to sign up user in identity provider.' };
      }
      // Belt-and-braces duplicate check BY ID: the email check above can't see a
      // provisioned account whose users.email differs from the normalized form
      // (legacy rows). Never provision a second profile for an id that has one.
      const existingById = await db.select({ id: users.id }).from(users)
        .where(eq(users.id, orphanSignIn.user.id)).limit(1);
      if (existingById.length > 0) {
        set.status = 400;
        return { success: false, error: 'Bad Request: User with this email is already registered. Please log in instead.' };
      }
      authUserId = orphanSignIn.user.id;
      console.warn(`[Register] Adopting orphaned Supabase auth user ${authUserId} (${email}) — auth user existed with no DB profile.`);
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

    // 3. Multi-step transaction: identity + demo-booking profile + subject slots + request
    const uid: string = authUserId;
    const result = await db.transaction(async (tx) => {
      const [insertedUser] = await tx.insert(users).values({
        id: uid, // Match Supabase Auth UUID
        email: email,
        fullName: fullName
      }).returning();

      await tx.insert(students).values({ id: insertedUser.id });

      const [pref] = await tx.insert(studentPreferences).values({
        studentId: insertedUser.id,
        grade,
        boardPreferred: boardPreferred || null,
        officialName: fullName,
        officialPhone: studentContact || null,
        gender: gender || null,
        city: city || null,
        parentName: parentName || null,
        parentPhone: parentPhone || null,
        batchSizePreference: batchSize || 'solo',
        demoTimeSlot: demoTimeSlot || null,
      }).returning();

      await tx.insert(studentRequests).values({
        studentId: insertedUser.id,
        preferenceId: pref.id,
        requestType: 'demo',
        grade,
        boardPreferred: boardPreferred || null,
        subjects: JSON.stringify(subjects),
        demoTimeSlot: demoTimeSlot || null,
      });

      // pricePerHour here is informational only — actual pricing is decided later when
      // admin allocates the student to a batch backed by a bundle (flat monthly price).
      for (const subject of subjects) {
        await tx.insert(studentSubjectSlots).values({
          preferenceId: pref.id,
          studentId: insertedUser.id,
          subject,
          grade,
          availability: '{}',
        });
      }

      return insertedUser;
    });

    // Post-commit verification on a fresh connection: we once had this transaction
    // resolve without throwing while nothing was actually persisted (transaction-mode
    // pooler dropped the commit), which returned a false 200 — the user got a working
    // login with zero profile rows and no demo request. Never report success without
    // seeing the committed row.
    const persisted = await db.select({ id: users.id }).from(users).where(eq(users.id, uid)).limit(1);
    if (persisted.length === 0) {
      throw new Error('Registration transaction did not persist — no users row visible after commit.');
    }

    if (!sessionToReturn) {
      // Email confirmation required but self-hosted GoTrue has no SMTP
      // configured (see docker-compose.yml) — signUp() above can't have
      // actually delivered a confirmation email. Generate + send it
      // ourselves via the same Gmail-backed helper admin-triggered auth
      // emails use, so "check your email" isn't a dead end. Sent only now
      // (post-commit) since emailLogs.recipientUserId FKs into users.id.
      const r = await generateAuthLink('signup_confirmation', email, uid, null, 'signup');
      if (!r.ok) console.warn(`[Register] Failed to send signup confirmation to ${email}: ${r.error}`);
    }

    try {
      await createAuditLog(
        'USER_REGISTERED',
        `New demo booking: ${fullName} (${email}) — ${grade}, ${subjects.join(', ')}`,
        result.id,
        { role: 'STUDENT', email, fullName, subjects, grade }
      );
    } catch (e) {
      console.warn('Audit logging failed', e);
    }

    try {
      const adminIds = await getAdminIds();
      await createBulkNotifications(adminIds, {
        category: 'ENROLLMENT',
        type: 'NEW_STUDENT_REQUEST',
        title: 'New Demo Booking',
        message: `${fullName} booked a demo for ${subjects.join(', ')} (${grade}).`,
        metadata: { studentId: result.id },
        email: true,
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify admins:', e);
    }

    return {
      success: true,
      message: 'Registration successful.',
      user: {
        id: result.id,
        email: result.email,
        fullName: result.fullName,
        role: 'STUDENT',
      },
      session: sessionToReturn,
    };
  } catch (err: any) {
    console.error('Registration Error:', err);
    // Roll the identity back if this request created it and provisioning failed —
    // otherwise the email is permanently stuck: signup says "already registered",
    // login "works" but the account has no profile rows. (Adopted orphans are left
    // alone: they can retry and hit the recovery path again.)
    if (authUserCreatedNow && authUserId && supabaseAdmin) {
      try {
        // Double-submit race guard: if a concurrent request already provisioned a
        // users row for this id (our transaction lost the PK race), the account is
        // real and working — deleting the auth user here would break their login.
        const provisionedElsewhere = await db.select({ id: users.id }).from(users)
          .where(eq(users.id, authUserId)).limit(1);
        if (provisionedElsewhere.length === 0) {
          await supabaseAdmin.admin.deleteUser(authUserId);
          console.warn(`[Register] Rolled back Supabase auth user ${authUserId} after failed provisioning.`);
        }
      } catch (cleanupErr) {
        console.error('[Register] Failed to roll back Supabase auth user:', cleanupErr);
      }
    }
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

/**
 * "Teach for us" lead capture — no Supabase user, no password. Admin follows up manually.
 */
/**
 * "Teach for us" signup — creates a real TEACHER account (Supabase user + users/teachers
 * rows), same shape as the student registerStudentViaDemo flow, plus a richer teacherApplications
 * intake record for admin review.
 */
/**
 * "Teach for us" lead capture — no Supabase user, no password. Admin reviews the
 * application and manually creates + emails credentials for approved applicants.
 */
export async function submitTeacherApplication({ body, headers, cookie, set }: any) {
  const {
    fullName, gender, qualification, city, contact, teachingExperience,
    subjects, gradeRange, flexibleHours, preferredTimeSlots, boards, medium, language, address, email, captchaToken,
  } = body;

  if (!fullName || !contact || !email) {
    set.status = 400;
    return { success: false, error: 'Bad Request: fullName, contact and email are required.' };
  }

  const ip = clientIp(headers);
  const rl = await enforceRateLimit({ set, ip, routeKey: 'teacher-application', limit: 5, windowSeconds: 600, extraKey: String(email).toLowerCase() });
  if (rl.blocked) return rl.response;

  // Not a Supabase auth call (no account is created), so Supabase's own captcha
  // integration never sees this request — verify the Turnstile token by hand.
  const captcha = await verifyTurnstileToken(captchaToken, ip);
  if (!captcha.success) {
    set.status = 400;
    return { success: false, error: captcha.error || 'Captcha verification failed.' };
  }

  try {
    const [inserted] = await db.insert(teacherApplications).values({
      fullName,
      gender: gender || null,
      // Accept either the new multi-select array shape or a legacy single string,
      // and always store JSON — matches subjects/preferredTimeSlots below.
      qualification: JSON.stringify(Array.isArray(qualification) ? qualification : qualification ? [qualification] : []),
      city: city || null,
      contact,
      teachingExperience: teachingExperience || null,
      subjects: JSON.stringify(subjects || []),
      gradeRange: JSON.stringify(Array.isArray(gradeRange) ? gradeRange : gradeRange ? [gradeRange] : []),
      flexibleHours: !!flexibleHours,
      preferredTimeSlots: JSON.stringify(preferredTimeSlots || []),
      boards: JSON.stringify(Array.isArray(boards) ? boards : boards ? [boards] : []),
      medium: JSON.stringify(Array.isArray(medium) ? medium : medium ? [medium] : []),
      language: JSON.stringify(Array.isArray(language) ? language : language ? [language] : []),
      address: address || null,
      email,
    }).returning();

    try {
      const adminIds = await getAdminIds();
      await createBulkNotifications(adminIds, {
        category: 'SYSTEM',
        type: 'NEW_TEACHER_APPLICATION',
        title: 'New Teacher Application',
        message: `${fullName} applied to teach with us (${(subjects || []).join(', ') || 'no subjects listed'}).`,
        metadata: { applicationId: inserted.id },
        email: true,
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify admins:', e);
    }

    return { success: true, message: 'Application submitted successfully.' };
  } catch (err: any) {
    console.error('Teacher Application Error:', err);
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

export async function getMe({ headers, cookie, set }: any) {
  const authHeader = (headers['authorization'] || cookie?.auth_token?.value);
  try {
    const user = await verifyToken(authHeader);

    // phone/location/preferredLanguage live on the role-specific table, not `users`
    // — profile edit forms need these to prefill, otherwise saving with an unloaded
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
    } else if (user.activeRole === 'PARENT') {
      const rows = await db.select({ phone: parents.phone, location: parents.location, preferredLanguage: parents.preferredLanguage }).from(parents).where(eq(parents.id, user.id)).limit(1);
      profile = rows[0] || null;
    }

    // Bucket is private (see storageUrl.ts) — the stored value is never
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
    const { role, phone, location, preferredLanguage, studentEmail } = body;

    if (role === 'ADMIN') {
      set.status = 400;
      return { success: false, error: 'Cannot sign up as ADMIN.' };
    }

    // studentEmail is only ever needed to create a BRAND NEW parent profile
    // (see the parentStudentLink insert further down) — this used to be
    // checked unconditionally, which meant a dual-role user (e.g. a real
    // student who is ALSO a real parent — has both a students and a parents
    // row) could never switch their active role back to PARENT: every
    // switch-request from auth/callback sends studentEmail: "" since it
    // isn't asking for one, so this always 400'd even though the parent
    // profile already existed and needed no student email at all. Now
    // deferred until after hasRoleProfile is known, and skipped entirely
    // when a parent profile already exists.
    const existingUserList = await db.select().from(users).where(eq(users.id, authUser.id)).limit(1);
    const userExists = existingUserList.length > 0;

    let studentId: string | null = null;
    if (role === 'PARENT' && studentEmail) {
      const studentUser = await db.select().from(users).where(eq(users.email, studentEmail)).limit(1);
      if (studentUser.length === 0) {
        set.status = 400;
        return { success: false, error: 'Linked student email not found.' };
      }
      studentId = studentUser[0].id;
    }

    let hasRoleProfile = false;
    if (userExists) {
      if (role === 'STUDENT') {
        const res = await db.select().from(students).where(eq(students.id, authUser.id)).limit(1);
        hasRoleProfile = res.length > 0;
      } else if (role === 'TEACHER') {
        const res = await db.select().from(teachers).where(eq(teachers.id, authUser.id)).limit(1);
        hasRoleProfile = res.length > 0;
      } else if (role === 'PARENT') {
        const res = await db.select().from(parents).where(eq(parents.id, authUser.id)).limit(1);
        hasRoleProfile = res.length > 0;
      }
    }

    // TEACHER/PARENT accounts are not self-serve (see CLAUDE.md) -- provisioned
    // only via admin approval / manual conversion. This must block regardless
    // of isSwitchRequest: that flag was only ever set by the one caller of this
    // endpoint (auth/callback's role-switch flow), but the endpoint itself is
    // reachable directly by anyone with a valid session, and without this
    // unconditional check a raw API call with `role: 'TEACHER'` and no
    // isSwitchRequest would silently create a real teachers row for any
    // authenticated user, regardless of what the frontend actually sends.
    if (!hasRoleProfile && (role === 'TEACHER' || role === 'PARENT')) {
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
        } else if (role === 'PARENT') {
          await tx.insert(parents).values({ id: authUser.id, phone, location, preferredLanguage });
          if (studentId) {
            await tx.insert(parentStudentLink).values({ parentId: authUser.id, studentId });
          }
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
      } else if (role === 'PARENT') {
        await tx.update(parents).set({ phone, location, preferredLanguage }).where(eq(parents.id, authUser.id));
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

export async function getAuditLogs({ headers, cookie, set }: any) {
  try {
    const user = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!user.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Only administrators can view audit logs.' };
    }

    const { desc } = await import('drizzle-orm');
    
    const logs = await db.select({
      id: auditLogs.id,
      action: auditLogs.action,
      message: auditLogs.message,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
      userId: auditLogs.userId,
      userEmail: users.email,
      userFullName: users.fullName
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(100);

    return { success: true, logs };
  } catch (err: any) {
    set.status = 401;
    return { success: false, error: err.message };
  }
}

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

// ──────────────────────────────────────────────────────────────────────────────
// Teacher application review (admin)
// ──────────────────────────────────────────────────────────────────────────────

export async function getTeacherApplications({ headers, cookie, query, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select().from(teacherApplications).orderBy(desc(teacherApplications.createdAt));
    const statusFilter = query?.status;
    const filtered = statusFilter && statusFilter !== 'all' ? rows.filter(r => r.status === statusFilter) : rows;

    const allEvalBatches = await db.select().from(batches).where(eq(batches.isEvaluation, true));
    const allEvalClasses = await db.select().from(classes).where(eq(classes.isEvaluation, true));

    const applicantEmails = filtered.map(a => a.email);
    const existingUsers = applicantEmails.length > 0
      ? await db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.email, applicantEmails))
      : [];

    return {
      success: true,
      applications: filtered.map(a => {
        const existingUser = existingUsers.find(u => u.email === a.email);
        const targetUserId = existingUser ? existingUser.id : a.id;

        const evalBatch = allEvalBatches.find(b => b.teacherId === targetUserId);
        const evalClass = evalBatch ? allEvalClasses.find(c => c.batchId === evalBatch.id) : null;
        
        return {
          ...a,
          subjects: JSON.parse(a.subjects || '[]'),
          preferredTimeSlots: JSON.parse(a.preferredTimeSlots || '[]'),
          qualification: parseMultiValue(a.qualification),
          gradeRange: parseMultiValue(a.gradeRange),
          boards: parseMultiValue(a.boards),
          medium: parseMultiValue(a.medium),
          language: parseMultiValue(a.language),
          evaluationBatch: evalBatch || null,
          evaluationClass: evalClass || null,
        }
      }),
    };
  } catch (err: any) {
    console.error('Get Teacher Applications Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: err.message };
  }
}

/**
 * Approves a teacher application: creates the real TEACHER account (Supabase user +
 * users/teachers rows) if one doesn't exist yet, and generates a Supabase set-password
 * link via the admin API. The link is emailed directly to the applicant and returned to
 * the admin UI.
 */
export async function approveTeacherApplication({ params, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Admin only.' };
    }

    if (!supabaseAdmin) {
      set.status = 500;
      return { success: false, error: 'Server not configured: SUPABASE_SERVICE_ROLE_KEY is missing on auth-service. Add it to services/auth-service/.env.local to enable approvals.' };
    }

    const rows = await db.select().from(teacherApplications).where(eq(teacherApplications.id, params.id)).limit(1);
    if (rows.length === 0) {
      set.status = 404;
      return { success: false, error: 'Application not found.' };
    }
    const application = rows[0];

    if (application.status === 'REJECTED') {
      set.status = 400;
      return { success: false, error: 'Cannot approve a rejected application.' };
    }

    // Falls back to the real prod domain, not localhost -- AUTH_FRONTEND_URL
    // was never actually set in .env.docker on EC2 (nothing needed it to be,
    // until this endpoint shipped), so every teacher-approval invite/reset
    // link was silently embedding a localhost:3006 redirect_to in prod. Local
    // dev overrides this via services/auth-service/.env.local.
    const authFrontendUrl = process.env.AUTH_FRONTEND_URL || 'https://auth.flextudy.in';
    const redirectTo = `${authFrontendUrl}/auth/reset-password`;

    let teacherUserId: string;
    let actionLink: string;

    const existingUser = await db.select().from(users).where(eq(users.email, application.email)).limit(1);

    if (existingUser.length > 0) {
      // Account already exists (e.g. re-approving after a link expired) — just
      // regenerate a fresh password-set link, don't recreate the account.
      teacherUserId = existingUser[0].id;
      const { data, error } = await supabaseAdmin.admin.generateLink({
        type: 'recovery',
        email: application.email,
        options: { redirectTo },
      });
      if (error || !data) {
        set.status = 500;
        return { success: false, error: error?.message || 'Failed to generate reset link.' };
      }
      actionLink = data.properties.action_link;
    } else {
      const { data, error } = await supabaseAdmin.admin.generateLink({
        type: 'invite',
        email: application.email,
        options: {
          redirectTo,
          data: { full_name: application.fullName, role: 'TEACHER' },
        },
      });
      if (error || !data.user) {
        set.status = 500;
        return { success: false, error: error?.message || 'Failed to create teacher account.' };
      }
      teacherUserId = data.user.id;
      actionLink = data.properties.action_link;

      await db.transaction(async (tx) => {
        await tx.insert(users).values({ id: teacherUserId, email: application.email, fullName: application.fullName });
        await tx.insert(teachers).values({ id: teacherUserId, phone: application.contact, location: application.city });
      });
    }

    const [updated] = await db.update(teacherApplications)
      .set({
        status: 'APPROVED',
        teacherId: teacherUserId,
        inviteLink: actionLink,
        approvedBy: admin.id,
        approvedAt: new Date(),
      })
      .where(eq(teacherApplications.id, params.id))
      .returning();

    try {
      await createNotification({
        userId: teacherUserId,
        category: 'SYSTEM',
        type: 'TEACHER_APPLICATION_APPROVED',
        title: 'Application approved',
        message: `Your teacher application has been approved. Please set your password using this link: ${actionLink}`,
        email: true,
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify approved teacher:', e);
    }

    return { success: true, application: { ...updated, link: actionLink } };
  } catch (err: any) {
    console.error('Approve Teacher Application Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

export async function rejectTeacherApplication({ params, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Admin only.' };
    }

    const updated = await db.update(teacherApplications)
      .set({ status: 'REJECTED', approvedBy: admin.id, approvedAt: new Date() })
      .where(eq(teacherApplications.id, params.id))
      .returning();

    if (updated.length === 0) {
      set.status = 404;
      return { success: false, error: 'Application not found.' };
    }

    // Revoke eval access immediately — ban the shadow user row so the eval JWT
    // is rejected by authMiddleware on the next request (no need to wait for
    // the 7-day expiry).  Uses applicationId as shadow userId (see createEvaluationBatch).
    await db.update(users)
      .set({ isBanned: true })
      .where(eq(users.id, params.id))
      .catch((e: any) => console.warn('[Eval] Failed to ban shadow user on rejection:', e));

    return { success: true, application: updated[0] };
  } catch (err: any) {
    console.error('Reject Teacher Application Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

export async function createEvaluationBatch({ params, body, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Admin only.' };
    }

    const { scheduledFor, durationMinutes } = body;
    if (!scheduledFor || !durationMinutes) {
      set.status = 400;
      return { success: false, error: 'scheduledFor and durationMinutes are required.' };
    }

    const applications = await db.select().from(teacherApplications).where(eq(teacherApplications.id, params.id)).limit(1);
    if (applications.length === 0) {
      set.status = 404;
      return { success: false, error: 'Application not found.' };
    }
    const application = applications[0];

    // Create shadow user if it doesn't exist
    const existingUsers = await db.select().from(users).where(eq(users.email, application.email)).limit(1);
    let targetUserId = application.id;

    if (existingUsers.length === 0) {
      await db.insert(users).values({
        id: application.id,
        email: application.email,
        fullName: application.fullName,
        isBanned: false,
        emailVerified: false,
      });
    } else {
      targetUserId = existingUsers[0].id;
    }

    const scheduledStart = new Date(scheduledFor);
    const scheduledEnd = new Date(scheduledStart.getTime() + durationMinutes * 60000);

    let batchId: string;
    let classId: string;

    await db.transaction(async (tx) => {
      const [batch] = await tx.insert(batches).values({
        teacherId: targetUserId,
        name: `Evaluation: ${application.fullName}`,
        subject: 'Demo',
        grade: 'All',
        startDate: scheduledStart,
        endDate: scheduledEnd,
        isEvaluation: true,
        maxStudents: 2,
      }).returning({ id: batches.id });
      batchId = batch.id;

      const [cls] = await tx.insert(classes).values({
        batchId: batch.id,
        teacherId: targetUserId,
        teacherName: `${application.fullName} (Eval)`,
        title: `Demo Class - ${application.fullName}`,
        scheduledFor: scheduledStart,
        duration: durationMinutes,
        isEvaluation: true,
        // classes.status defaults to PENDING -- teacherJoinRoom (the actual
        // LiveKit-token-minting endpoint the classroom page calls) rejects
        // anything except APPROVED/ACTIVE with a 400. An eval class is
        // admin-scheduled and pre-approved by construction, so there's no
        // separate approval step to wait for the way a real booked class has.
        status: 'APPROVED',
      }).returning({ id: classes.id });
      classId = cls.id;
    });

    const jwtSecret = process.env.SUPABASE_JWT_SECRET || 'fallback_secret_for_local_dev';
    // Expires 24h after the class actually ends, not a flat 7 days from mint
    // time — a fixed 7d window meant a class scheduled further out than that
    // would have its own join link expire before the class even started, and
    // conversely left a near-term class's link valid for a full week after a
    // 30-minute session, longer than useful for something that grants TEACHER
    // role scope (albeit one already checked to carry no cross-tenant access
    // — see the ownership/role checks this token still has to pass on every
    // real request). Floored at 24h from now so a same-day eval doesn't get
    // an unreasonably short window either.
    const evalTokenExpiresAt = new Date(Math.max(
      scheduledEnd.getTime() + 24 * 60 * 60 * 1000,
      Date.now() + 24 * 60 * 60 * 1000,
    ));
    const evalToken = jwt.sign({
      sub: targetUserId,
      id: targetUserId,
      email: application.email,
      roles: ['TEACHER'],
      activeRole: 'TEACHER',
      isEvaluation: true,
      user_metadata: { role: 'TEACHER', host_role: 'TEACHER', isEvaluation: true }
    }, jwtSecret, { expiresIn: Math.floor((evalTokenExpiresAt.getTime() - Date.now()) / 1000) });

    const hostUrl = process.env.TEACHER_FRONTEND_URL || 'https://host.flextudy.in';
    const evalLink = `${hostUrl}/evaluation/${application.id}?token=${evalToken}`;

    // Send email to applicant via notification helper
    try {
      await createNotification({
        userId: targetUserId,
        category: 'SYSTEM',
        type: 'CUSTOM_BROADCAST',
        title: EVALUATION_INVITE_TITLE,
        message: evaluationInviteBody({ fullName: application.fullName, scheduledFor: scheduledStart, evalLink }),
        email: true
      });
      // Notify the admin who scheduled it
      await createNotification({
        userId: admin.id,
        category: 'SYSTEM',
        type: 'CUSTOM_BROADCAST',
        title: 'Evaluation Batch Created',
        message: `Evaluation for ${application.fullName} has been scheduled for ${scheduledStart.toLocaleString()}.`,
        email: false
      });
    } catch (e) {
      console.warn('[Notify] Failed to notify about evaluation batch:', e);
    }

    return { success: true, link: evalLink };
  } catch (err: any) {
    console.error('Create Evaluation Batch Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

export async function createEvaluationSession({ body, cookie, set }: any) {
  try {
    const { token } = body;
    if (!token) {
      set.status = 400;
      return { success: false, error: 'Missing token' };
    }

    const jwtSecret = process.env.SUPABASE_JWT_SECRET || 'fallback_secret_for_local_dev';
    try {
      const decoded: any = jwt.verify(token, jwtSecret);
      if (!decoded.isEvaluation) {
        throw new Error('Invalid token type');
      }

      const oneDaySeconds = 24 * 60 * 60;
      cookie.auth_token.value = token;
      cookie.auth_token.httpOnly = true;
      cookie.auth_token.secure = true;
      cookie.auth_token.sameSite = 'none';
      cookie.auth_token.path = '/';
      cookie.auth_token.maxAge = oneDaySeconds;
      
      // A given shadow teacher can accumulate more than one eval class if an
      // admin re-schedules or a token gets reused across attempts -- without
      // ordering, LIMIT 1 returns an arbitrary (effectively oldest, in
      // practice) row instead of the one this token's own scheduling call
      // actually just created, silently pointing the join at a stale class.
      const evalClasses = await db.select().from(classes).where(and(eq(classes.teacherId, decoded.id), eq(classes.isEvaluation, true))).orderBy(desc(classes.scheduledFor)).limit(1);
      const classId = evalClasses.length > 0 ? evalClasses[0].id : null;

      return { success: true, redirect: classId ? `/classroom/${classId}` : '/' };
    } catch (e) {
      set.status = 401;
      return { success: false, error: 'Invalid or expired token' };
    }
  } catch (err: any) {
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

export async function getEvaluationInfo({ query, set }: any) {
  try {
    const { token } = query;
    if (!token) {
      set.status = 400;
      return { success: false, error: 'Missing token' };
    }
    const jwtSecret = process.env.SUPABASE_JWT_SECRET || 'fallback_secret_for_local_dev';
    let decoded: any;
    try {
      decoded = jwt.verify(token, jwtSecret);
      if (!decoded.isEvaluation) throw new Error('Invalid type');
    } catch {
      set.status = 401;
      return { success: false, error: 'Invalid or expired token' };
    }

    const application = await db.select().from(teacherApplications).where(eq(teacherApplications.email, decoded.email)).limit(1);
    const evalClasses = await db.select().from(classes).where(and(eq(classes.teacherId, decoded.id), eq(classes.isEvaluation, true))).orderBy(desc(classes.scheduledFor)).limit(1);
    
    if (application.length === 0 || evalClasses.length === 0) {
      set.status = 404;
      return { success: false, error: 'Evaluation session not found' };
    }

    return {
      success: true,
      application: {
        fullName: application[0].fullName,
        email: application[0].email,
      },
      class: {
        id: evalClasses[0].id,
        scheduledFor: evalClasses[0].scheduledFor,
        duration: evalClasses[0].duration,
        status: evalClasses[0].status,
      }
    };
  } catch (err: any) {
    set.status = 500;
    return { success: false, error: `Internal Server Error: ${err.message}` };
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Platform-wide account moderation (admin-only) — distinct from Phase 8's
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
      await createAuditLog('USER_SUSPENDED', `Admin suspended ${updated[0].fullName} until ${updated[0].suspendedUntil?.toISOString()}${reason ? ` — ${reason}` : ''}.`, admin.id, { targetUserId: params.id, until, reason });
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
      await createAuditLog('USER_BANNED', `Admin banned ${updated[0].fullName}${reason ? ` — ${reason}` : ''}.`, admin.id, { targetUserId: params.id, reason });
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

// ──────────────────────────────────────────────────────────────────────────────
// Admin parent management — parent_student_link is otherwise only ever populated
// by an exact-email match at the parent's own profile-completion step (see
// completeProfile above); this gives admins an override/multi-child flow on top
// of that, without changing the self-serve path. Not a parent-facing portal —
// parents keep authenticating via the existing `learn` portal.
// ──────────────────────────────────────────────────────────────────────────────

export async function getParentsDirectory({ headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }

    const rows = await db.select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: parents.phone,
      location: parents.location,
      isBanned: users.isBanned,
      suspendedUntil: users.suspendedUntil,
      avatarUrl: users.avatarUrl,
    })
      .from(parents)
      .innerJoin(users, eq(parents.id, users.id))
      .where(isNull(users.deletedAt))
      .orderBy(users.fullName);

    const links = await db.select({
      parentId: parentStudentLink.parentId,
      studentId: parentStudentLink.studentId,
      relationship: parentStudentLink.relationship,
      studentName: users.fullName,
      studentEmail: users.email,
    })
      .from(parentStudentLink)
      .innerJoin(users, eq(parentStudentLink.studentId, users.id));

    const childrenByParent = new Map<string, { id: string; fullName: string; email: string; relationship: string | null }[]>();
    for (const l of links) {
      const list = childrenByParent.get(l.parentId) || [];
      list.push({ id: l.studentId, fullName: l.studentName, email: l.studentEmail, relationship: l.relationship });
      childrenByParent.set(l.parentId, list);
    }

    const result = await signAvatarUrls(rows.map((r) => ({ ...r, children: childrenByParent.get(r.id) || [] })));

    return { success: true, parents: result };
  } catch (err: any) {
    console.error('getParentsDirectory Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function linkParentToStudent({ body, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }
    const { parentId, studentId, relationship } = body;
    if (!parentId || !studentId) {
      set.status = 400; return { success: false, error: 'parentId and studentId are required.' };
    }

    const [parentRow, studentRow] = await Promise.all([
      db.select().from(parents).where(eq(parents.id, parentId)).limit(1),
      db.select().from(students).where(eq(students.id, studentId)).limit(1),
    ]);
    if (parentRow.length === 0) { set.status = 404; return { success: false, error: 'Parent not found.' }; }
    if (studentRow.length === 0) { set.status = 404; return { success: false, error: 'Student not found.' }; }

    const existing = await db.select().from(parentStudentLink)
      .where(and(eq(parentStudentLink.parentId, parentId), eq(parentStudentLink.studentId, studentId)))
      .limit(1);
    if (existing.length > 0) {
      return { success: true, alreadyLinked: true };
    }

    await db.insert(parentStudentLink).values({ parentId, studentId, relationship: relationship || null });

    try {
      await createAuditLog('SYSTEM_EVENT', `Admin linked parent to student.`, admin.id, { parentId, studentId });
    } catch (e) {
      console.warn('[Audit] Failed to log parent link:', e);
    }

    return { success: true };
  } catch (err: any) {
    console.error('linkParentToStudent Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}

export async function unlinkParentFromStudent({ body, headers, cookie, set }: any) {
  try {
    const admin = await verifyToken((headers['authorization'] || cookie?.auth_token?.value));
    if (!admin.roles.includes('ADMIN')) {
      set.status = 403; return { success: false, error: 'Forbidden: Admin only.' };
    }
    const { parentId, studentId } = body;
    if (!parentId || !studentId) {
      set.status = 400; return { success: false, error: 'parentId and studentId are required.' };
    }

    await db.delete(parentStudentLink)
      .where(and(eq(parentStudentLink.parentId, parentId), eq(parentStudentLink.studentId, studentId)));

    try {
      await createAuditLog('SYSTEM_EVENT', `Admin unlinked parent from student.`, admin.id, { parentId, studentId });
    } catch (e) {
      console.warn('[Audit] Failed to log parent unlink:', e);
    }

    return { success: true };
  } catch (err: any) {
    console.error('unlinkParentFromStudent Error:', err);
    if (err.message.startsWith('Unauthorized:')) { set.status = 401; return { success: false, error: err.message }; }
    set.status = 500; return { success: false, error: err.message };
  }
}
