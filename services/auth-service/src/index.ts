import { Elysia, t } from 'elysia';
import { cors } from '@elysiajs/cors';
import { announceWrites } from '../../shared/liveSync';
import { getMe, completeProfile, updateProfile, getUserById, getAuditLogs, verifyAdmin, activatePortalSession, suspendUser, banUser, reinstateUser, generateAvatarUploadUrl, setAvatar, forgotPassword } from './controllers';
import { listAuthUsers, deleteAuthUser, confirmAuthUserEmail, deleteUser } from './adminUsersControllers';
import { resetTwoStep } from './adminUsersControllers';
import { getEmailSettings, updateEmailSettings, getEmailLogs, resendConfirmation, sendPasswordReset, sendInvite, bulkResendTeacherConfirmation } from './emailSettingsControllers';
import { generateTeacherApplicationUploadUrl, submitTeacherApplication, getTeacherApplications, updateTeacherApplication, adminCreateTeacherApplication } from './teacherApplicationControllers';
import { workerData } from 'worker_threads';

const port = workerData?.port || process.env.PORT || 3101;

if (!process.env.DATABASE_URL) throw new Error('Startup error: DATABASE_URL is missing.');
if (!process.env.SUPABASE_URL) throw new Error('Startup error: SUPABASE_URL is missing.');
if (!process.env.SUPABASE_ANON_KEY) throw new Error('Startup error: SUPABASE_ANON_KEY is missing.');
if (!process.env.SUPABASE_JWT_SECRET) throw new Error('Startup error: SUPABASE_JWT_SECRET is missing.');

// This endpoint sets httpOnly session cookies (see /auth/session below), so
// `credentials: true` + a wide-open origin would let any external site read
// cookie-authenticated responses via CORS. Allow-list the 5 known frontends
// (dev ports + CORS_ALLOWED_ORIGINS-configured prod domains) instead of
// reflecting every Origin.
const devOriginPattern = /^http:\/\/(localhost|127\.0\.0\.1):(3106|3107|3108|3109|3110)$/;
const prodOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const allowedOrigins: (string | RegExp)[] = [devOriginPattern, ...prodOrigins];

const app = new Elysia()
  .use(cors({ origin: allowedOrigins, credentials: true }))
  .onAfterHandle(announceWrites)
  .onError(({ code, error, set }: any) => {
    if (code === 'NOT_FOUND') {
      set.status = 404;
      return { success: false, error: 'Not Found' };
    }
    console.error(`Error (${code}):`, error);
    if (code === 'VALIDATION') {
      set.status = 400;
      return { success: false, error: 'Validation Error', details: error.validator };
    }
    return { success: false, error: error.message };
  })
  .post('/auth/complete-profile', completeProfile, {
    body: t.Object({
      role: t.Union([
        t.Literal('ADMIN'),
        t.Literal('TEACHER'),
        t.Literal('STUDENT'),
      ]),
      phone: t.Optional(t.String()),
      location: t.Optional(t.String()),
      preferredLanguage: t.Optional(t.String()),
      studentEmail: t.Optional(t.Union([t.String({ format: 'email' }), t.Literal('')]))
    })
  })
  .post('/auth/update-profile', updateProfile, {
    body: t.Object({
      fullName: t.String({ minLength: 2 }),
      role: t.Optional(t.String()),
      phone: t.Optional(t.String()),
      location: t.Optional(t.String()),
      preferredLanguage: t.Optional(t.String()),
      qualification: t.Optional(t.String()),
      yearsExperience: t.Optional(t.Union([t.Number(), t.String(), t.Null()])),
      subjectsTaught: t.Optional(t.Array(t.String())),
      bio: t.Optional(t.String())
    })
  })
  .get('/auth/me', getMe)
  .post('/auth/profile/avatar-upload-url', generateAvatarUploadUrl, {
    body: t.Object({ fileName: t.String({ minLength: 1 }) })
  })
  .post('/auth/profile/avatar', setAvatar, {
    body: t.Object({ avatarUrl: t.String({ minLength: 1 }) })
  })
  .get('/auth/users/:id', getUserById)
  .get('/auth/verify-admin', verifyAdmin)
  .post('/auth/activate-portal', activatePortalSession)
  .post('/auth/forgot-password', forgotPassword, {
    body: t.Object({
      email: t.String({ format: 'email' }),
    }),
  })
  .get('/admin/audit-logs', getAuditLogs)
  .post('/admin/users/:id/suspend', suspendUser)
  .post('/admin/users/:id/ban', banUser)
  .post('/admin/users/:id/reinstate', reinstateUser)
  .post('/admin/users/:id/reset-two-step', resetTwoStep)
  .get('/admin/auth-users', listAuthUsers)
  .delete('/admin/auth-users/:id', deleteAuthUser)
  .delete('/admin/users/:id', deleteUser)
  .post('/admin/auth-users/:id/confirm-email', confirmAuthUserEmail)
  .post('/auth/session', ({ body, set, cookie: { auth_token, refresh_token } }: any) => {
    if (!body.access_token || !body.refresh_token) {
      set.status = 400;
      return { success: false, error: 'Missing tokens' };
    }
    const secure = process.env.NODE_ENV === 'production';
    auth_token.set({
      value: body.access_token,
      httpOnly: true,
      secure,
      path: '/',
      maxAge: 31536000,
      sameSite: 'lax',
    });
    refresh_token.set({
      value: body.refresh_token,
      httpOnly: true,
      secure,
      path: '/',
      maxAge: 31536000,
      sameSite: 'lax',
    });
    return { success: true };
  }, {
    body: t.Object({
      access_token: t.String(),
      refresh_token: t.String(),
    })
  })
  .post('/auth/logout', ({ cookie: { auth_token, refresh_token } }: any) => {
    auth_token.remove();
    refresh_token.remove();
    return { success: true };
  })
  .get('/auth/reset-password', ({ query, set }: any) => {
    const params = new URLSearchParams(query as any).toString();
    const gotrueUrl = process.env.GOTRUE_URL || process.env.SUPABASE_URL;
    set.redirect = `${gotrueUrl}/auth/v1/verify?${params}`;
  })
  .get('/auth/callback', ({ query, set }: any) => {
    const params = new URLSearchParams(query as any).toString();
    const gotrueUrl = process.env.GOTRUE_URL || process.env.SUPABASE_URL;
    set.redirect = `${gotrueUrl}/auth/v1/verify?${params}`;
  })
  .get('/', () => ({ status: 'ok', service: 'auth-service' }))
  .get('/health', () => ({ status: 'ok', service: 'auth-service' }))
  .get('/admin/email-settings', getEmailSettings)
  .patch('/admin/email-settings', updateEmailSettings)
  .get('/admin/email-logs', getEmailLogs)
  .post('/admin/email/resend-confirmation', resendConfirmation, {
    body: t.Object({ userId: t.Optional(t.String()), email: t.String({ format: 'email' }) })
  })
  .post('/admin/email/send-password-reset', sendPasswordReset, {
    body: t.Object({ userId: t.Optional(t.String()), email: t.String({ format: 'email' }) })
  })
  .post('/admin/email/invite', sendInvite, {
    body: t.Object({ email: t.String({ format: 'email' }), data: t.Optional(t.Any()) })
  })
  .post('/admin/email/bulk-resend-teacher-confirmation', bulkResendTeacherConfirmation)
  .post('/public/teacher-applications/upload-url', generateTeacherApplicationUploadUrl)
  .post('/public/teacher-applications', submitTeacherApplication)
  .get('/admin/teacher-applications', getTeacherApplications)
  .post('/admin/teacher-applications', adminCreateTeacherApplication)
  .patch('/admin/teacher-applications/:applicationId', updateTeacherApplication);

app.listen({
  port: Number(port),
  hostname: '0.0.0.0'
}, () => {
  console.log(`Auth & Identity Service is running on http://${app.server?.hostname}:${app.server?.port}`);
});
