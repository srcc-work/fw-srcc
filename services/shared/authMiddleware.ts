import { Elysia } from 'elysia';
import { GoTrueClient } from '@supabase/gotrue-js';
import { redis } from './redis';
import { db } from './db';
import { users } from './schema';
import { eq, sql } from 'drizzle-orm';
import jwt from 'jsonwebtoken';

import { getCache, setCache } from './redis';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const jwtSecret = process.env.SUPABASE_JWT_SECRET || 'fallback_secret_for_local_dev';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Server configuration error: SUPABASE_URL or SUPABASE_ANON_KEY is missing.');
}

const supabase = new GoTrueClient({ url: `${supabaseUrl}/auth/v1`, headers: { Authorization: `Bearer ${supabaseAnonKey}`, apikey: supabaseAnonKey } });

export interface AuthUser {
  id: string;
  email: string;
  roles: ('ADMIN' | 'TEACHER' | 'STUDENT')[];
  fullName: string;
  activeRole?: string;
  isEvaluation?: boolean;
}

export async function verifyTokenRaw(tokenOrHeader: string | undefined): Promise<any> {
  if (!tokenOrHeader) {
    throw new Error('Unauthorized: Missing token.');
  }

  const token = tokenOrHeader.startsWith('Bearer ') ? tokenOrHeader.split(' ')[1] : tokenOrHeader;
  
  // Intercept evaluation tokens - verify signature then check revocation (isBanned
  // on the shadow user row) so rejecting an application immediately revokes access
  // without waiting for the 7-day JWT expiry.
  try {
    const decoded: any = jwt.decode(token);
    if (decoded && decoded.isEvaluation) {
      const payload: any = jwt.verify(token, jwtSecret);
      // Shadow user ban check - lightweight, no GoTrue round-trip needed.
      const shadowUser = await db.select({ isBanned: users.isBanned })
        .from(users).where(eq(users.id, payload.id)).limit(1);
      if (shadowUser.length > 0 && shadowUser[0].isBanned) {
        throw new Error('Unauthorized: Evaluation access has been revoked.');
      }
      return payload;
    }
  } catch (err) {
    // If it's not a valid custom JWT or signature fails, we fall through to let GoTrue handle it or fail
    if ((err as Error).name === 'JsonWebTokenError') {
       throw new Error(`Unauthorized: Invalid evaluation token`);
    }
    // Re-throw explicit Unauthorized errors (ban check above, expiry, etc.)
    if ((err as Error).message.startsWith('Unauthorized:')) {
      throw err;
    }
  }

  const cacheKey = `auth:token:${token.slice(-30)}`;

  try {
    const cached = await getCache<any>(cacheKey);
    if (cached) return cached;
  } catch (err) {
    console.warn('[Redis] Failed to fetch cached token:', err);
  }

  const { data: { user }, error } = await supabase.getUser(token);

  if (error || !user) {
    throw new Error(`Unauthorized: ${error?.message || 'Invalid token'}`);
  }

  // Two-step sign-in has to be enforced here, not only on the login page: GoTrue
  // hands out a working one-step (aal1) token for the password alone. getUser has
  // just verified the signature, so the decoded claim can be trusted.
  if (user.factors?.some((f) => f.status === 'verified') && (jwt.decode(token) as any)?.aal !== 'aal2') {
    throw new Error('Unauthorized: Enter your two-step code to continue.');
  }

  try {
    await setCache(cacheKey, user, 300); // Cache for 5 minutes
  } catch (err) {
    console.warn('[Redis] Failed to cache token:', err);
  }

  return user;
}

export async function verifyToken(tokenOrHeader: string | undefined, origin?: string): Promise<AuthUser> {
  const userFromToken = await verifyTokenRaw(tokenOrHeader);
  
  if (userFromToken.isEvaluation) {
    return userFromToken as AuthUser;
  }

  const userId = userFromToken.id;

  const cacheKey = `user:roles:${userId}`;
  // Unlike getCache/setCache elsewhere, this hot path used to call ioredis
  // directly - if Redis is ever unreachable, that throws and takes down
  // EVERY authenticated request platform-wide instead of just degrading to a
  // DB-only role lookup. Fail open to a cache miss instead.
  let cachedRolesStr: string | null = null;
  try {
    cachedRolesStr = await redis.get(cacheKey);
  } catch (err: any) {
    console.warn('[Redis] Failed to fetch cached user roles, falling back to DB:', err.message);
  }

  let userRoles: any[] = [];
  let fullName = userFromToken.user_metadata?.full_name || userFromToken.email?.split('@')[0] || 'Unknown';

  const dbUser = await db.select({
    fullName: users.fullName,
    isBanned: users.isBanned,
    suspendedUntil: users.suspendedUntil,
    emailVerified: users.emailVerified,
    deletedAt: users.deletedAt,
  }).from(users).where(eq(users.id, userId)).limit(1);
  if (dbUser.length === 0) {
    throw new Error('Unauthorized: User profile not registered in database.');
  }
  fullName = dbUser[0].fullName;

  // Belt-and-suspenders: the GoTrue identity is hard-deleted at the same time as
  // this flag is set, which already kills login going forward. This check exists
  // for the up-to-5-minute window where verifyTokenRaw's Redis cache (keyed by
  // token, not userId - can't be proactively evicted from the delete endpoint)
  // could otherwise still return a cached "valid" GoTrue user for an
  // already-deleted account. Not cached itself, so it closes that window on the
  // very next request.
  if (dbUser[0].deletedAt) {
    throw new Error('Unauthorized: This account has been deleted.');
  }
  if (dbUser[0].isBanned) {
    throw new Error('Unauthorized: This account has been banned. Contact support for assistance.');
  }
  if (dbUser[0].suspendedUntil && dbUser[0].suspendedUntil.getTime() > Date.now()) {
    throw new Error(`Unauthorized: This account is suspended until ${dbUser[0].suspendedUntil.toISOString()}.`);
  }

  // Enforced here (not just at signup) so it applies to every authenticated route
  // across all five services, and to tokens issued before this feature existed.
  // dbUser.emailVerified is the grandfather flag (true for every pre-existing
  // account, see the one-time backfill) OR gets flipped true below the first
  // time a genuinely-confirmed new user is seen - either way it's the gate, not
  // a live Supabase call on every request.
  const liveConfirmed = Boolean((userFromToken as any).email_confirmed_at || (userFromToken as any).confirmed_at);
  if (!dbUser[0].emailVerified && !liveConfirmed) {
    throw new Error('Unauthorized: Please verify your email before continuing. Check your inbox for the confirmation link.');
  }
  if (!dbUser[0].emailVerified && liveConfirmed) {
    // Don't block this request on the write.
    db.update(users).set({ emailVerified: true }).where(eq(users.id, userId)).catch((err: any) => {
      console.warn('[AuthMiddleware] Failed to sync emailVerified flag:', err.message);
    });
  }

  if (cachedRolesStr) {
    userRoles = JSON.parse(cachedRolesStr);
  } else {
    const result = await db.execute(sql`
      SELECT 
        EXISTS(SELECT 1 FROM students WHERE id = ${userId}::uuid) as is_student,
        EXISTS(SELECT 1 FROM teachers WHERE id = ${userId}::uuid) as is_teacher,
        EXISTS(SELECT 1 FROM admins WHERE id = ${userId}::uuid) as is_admin
    `);
    const row = (result as any[])[0];

    if (row.is_admin) userRoles.push('ADMIN');
    if (row.is_teacher) userRoles.push('TEACHER');
    if (row.is_student) userRoles.push('STUDENT');

    try {
      await redis.setex(cacheKey, 3600, JSON.stringify(userRoles));
    } catch (err: any) {
      console.warn('[Redis] Failed to cache user roles:', err.message);
    }
  }

  // Determine activeRole from per-portal JWT metadata fields (set by /auth/activate-portal)
  // Falls back to legacy user_metadata.role, then to DB roles
  const o = (origin || '').toLowerCase();
  let activeRole: string | undefined;

  if (o.includes(':3109') || o.includes('admin.') || o.includes('admin-')) {
    // Admin portal: read admin_role field, cross-verify with DB
    const jwtRole = userFromToken.user_metadata?.admin_role;
    if (jwtRole === 'ADMIN' && userRoles.includes('ADMIN')) activeRole = 'ADMIN';
    else if (userRoles.includes('ADMIN')) activeRole = 'ADMIN'; // fallback: DB has ADMIN role
  } else if (o.includes(':3107') || o.includes('teach.') || o.includes('teach-')) {
    // Teach (teacher) portal - folder/subdomain renamed from "host" 2026-09-07,
    // internal claim field name (host_role) kept as-is, not a public-facing name.
    const jwtRole = userFromToken.user_metadata?.host_role;
    if (jwtRole === 'TEACHER' && userRoles.includes('TEACHER')) activeRole = 'TEACHER';
    else if (userRoles.includes('TEACHER')) activeRole = 'TEACHER';
  } else if (o.includes(':3108') || o.includes('class.') || o.includes('class-')) {
    // Class (student) portal - folder/subdomain renamed from "learn" 2026-09-07,
    // internal claim field name (learn_role) kept as-is, not a public-facing name.
    const jwtRole = userFromToken.user_metadata?.learn_role;
    if (jwtRole === 'STUDENT' && userRoles.includes('STUDENT')) activeRole = 'STUDENT';
    else if (userRoles.includes('STUDENT')) activeRole = 'STUDENT';
  }

  // Final fallback: legacy user_metadata.role, then highest-priority DB role
  if (!activeRole) {
    activeRole = userFromToken.user_metadata?.role
      || (userRoles.includes('ADMIN') ? 'ADMIN'
        : userRoles.includes('TEACHER') ? 'TEACHER'
        : userRoles.includes('STUDENT') ? 'STUDENT'
        : undefined);
  }

  return {
    id: userId,
    email: userFromToken.email || '',
    roles: userRoles,
    fullName,
    activeRole,
  };
}

// NOTE: this previously used `onBeforeHandle` and returned `{ user }` on success -
// in Elysia, a non-undefined return from onBeforeHandle short-circuits the response,
// so every route using it would have received `{ user }` as its body instead of ever
// reaching the handler. `resolve()` is the correct primitive: it injects into context
// without short-circuiting, and thrown errors are still caught by each service's
// existing `.onError()` handler (using the `set.status` already assigned below).
export const authPlugin = new Elysia({ name: 'auth' })
  .macro(({ resolve }) => ({
    requireAuth(roles?: ('ADMIN' | 'TEACHER' | 'STUDENT')[]) {
      resolve(async ({ headers, set, cookie }: any) => {
        let authHeader = headers['authorization'];
        if (!authHeader && cookie?.auth_token?.value) {
          authHeader = cookie.auth_token.value;
        }
        try {
          const user = await verifyToken(authHeader, headers['origin']);
          // Gate on activeRole (the per-origin role, cross-verified against the
          // real DB role table by /auth/activate-portal), not the raw `roles`
          // list of every role this user holds anywhere. Checking `roles` here
          // would let a user who legitimately has, say, a STUDENT profile call
          // a TEACHER-only endpoint through the student portal's origin merely
          // because they *also* separately have a TEACHER profile elsewhere --
          // the whole point of activate-portal is that access is scoped to the
          // portal actually being used, not to every role the account has.
          if (roles && !(user.activeRole && roles.includes(user.activeRole as any))) {
            set.status = 403;
            throw new Error(`Forbidden: Requires one of these roles: ${roles.join(', ')}`);
          }
          return { user };
        } catch (err: any) {
          set.status = set.status === 403 ? 403 : 401;
          throw err;
        }
      });
    }
  }));
