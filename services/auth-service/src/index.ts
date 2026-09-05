import { Elysia, t } from 'elysia';
import { cors } from '@elysiajs/cors';
import { registerStudentViaDemo, getMe, completeProfile, updateProfile, getUserById, getAuditLogs, verifyAdmin, activatePortalSession, submitTeacherApplication, getTeacherApplications, approveTeacherApplication, rejectTeacherApplication, suspendUser, banUser, reinstateUser, getParentsDirectory, linkParentToStudent, unlinkParentFromStudent, generateAvatarUploadUrl, setAvatar, createEvaluationBatch, createEvaluationSession, getEvaluationInfo, forgotPassword } from './controllers';
import { listAuthUsers, deleteAuthUser, confirmAuthUserEmail, deleteUser } from './adminUsersControllers';
import { getOrCreateParentConnectToken, getParentConnectStatus, previewParentConnectToken, completeParentConnect, registerParent } from './parentConnectControllers';
import { getEmailSettings, updateEmailSettings, getEmailLogs, resendConfirmation, sendPasswordReset, sendInvite, bulkResendTeacherConfirmation } from './emailSettingsControllers';
import { workerData } from 'worker_threads';

const port = workerData?.port || process.env.PORT || 3001;

if (!process.env.DATABASE_URL) throw new Error('Startup error: DATABASE_URL is missing.');
if (!process.env.SUPABASE_URL) throw new Error('Startup error: SUPABASE_URL is missing.');
if (!process.env.SUPABASE_ANON_KEY) throw new Error('Startup error: SUPABASE_ANON_KEY is missing.');
if (!process.env.SUPABASE_JWT_SECRET) throw new Error('Startup error: SUPABASE_JWT_SECRET is missing.');

const app = new Elysia()
  .use(cors({ origin: true, credentials: true }))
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
  .post('/auth/register', registerStudentViaDemo, {
    body: t.Object({
      email: t.String({ format: 'email' }),
      password: t.String({ minLength: 6 }),
      fullName: t.String({ minLength: 2 }),
      gender: t.Optional(t.String()),
      grade: t.String({ minLength: 1 }),
      boardPreferred: t.Optional(t.String()),
      city: t.Optional(t.String()),
      studentContact: t.Optional(t.String()),
      parentName: t.Optional(t.String()),
      parentPhone: t.Optional(t.String()),
      subjects: t.Array(t.String(), { minItems: 1 }),
      demoTimeSlot: t.Optional(t.String()),
      batchSize: t.Optional(t.Union([t.Literal('solo'), t.Literal('duo'), t.Literal('squad')])),
      captchaToken: t.String({ minLength: 1 }),
    })
  })
  .post('/auth/teacher-application', submitTeacherApplication, {
    body: t.Object({
      fullName: t.String({ minLength: 2 }),
      gender: t.Optional(t.String()),
      qualification: t.Optional(t.Array(t.String())),
      city: t.Optional(t.String()),
      contact: t.String({ minLength: 1 }),
      teachingExperience: t.Optional(t.String()),
      subjects: t.Optional(t.Array(t.String())),
      gradeRange: t.Optional(t.Array(t.String())),
      flexibleHours: t.Optional(t.Boolean()),
      preferredTimeSlots: t.Optional(t.Array(t.String())),
      boards: t.Optional(t.Array(t.String())),
      medium: t.Optional(t.Array(t.String())),
      language: t.Optional(t.Array(t.String())),
      address: t.Optional(t.String()),
      email: t.String({ format: 'email' }),
      captchaToken: t.String({ minLength: 1 }),
    })
  })
  .post('/auth/complete-profile', completeProfile, {
    body: t.Object({
      role: t.Union([
        t.Literal('ADMIN'),
        t.Literal('TEACHER'),
        t.Literal('STUDENT'),
        t.Literal('PARENT')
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
  .get('/admin/teacher-applications', getTeacherApplications)
  .post('/admin/teacher-applications/:id/approve', approveTeacherApplication)
  .post('/admin/teacher-applications/:id/reject', rejectTeacherApplication)
  .post('/admin/teacher-applications/:id/evaluation-batch', createEvaluationBatch)
  .get('/auth/evaluation-info', getEvaluationInfo)
  .post('/auth/evaluation/session', createEvaluationSession)
  .post('/admin/users/:id/suspend', suspendUser)
  .post('/admin/users/:id/ban', banUser)
  .post('/admin/users/:id/reinstate', reinstateUser)
  .get('/admin/auth-users', listAuthUsers)
  .delete('/admin/auth-users/:id', deleteAuthUser)
  .delete('/admin/users/:id', deleteUser)
  .post('/admin/auth-users/:id/confirm-email', confirmAuthUserEmail)
  .get('/admin/parents-directory', getParentsDirectory)
  .post('/admin/parent-links', linkParentToStudent)
  .delete('/admin/parent-links', unlinkParentFromStudent)
  .post('/student/parent-connect/token', getOrCreateParentConnectToken)
  .get('/student/parent-connect/status', getParentConnectStatus)
  .get('/parent-connect/preview', previewParentConnectToken)
  .post('/parent-connect/complete', completeParentConnect, {
    body: t.Object({
      token: t.String({ minLength: 1 }),
      relationship: t.Optional(t.String()),
    })
  })
  .post('/auth/register-parent', registerParent, {
    body: t.Object({
      email: t.String({ format: 'email' }),
      password: t.String({ minLength: 6 }),
      fullName: t.String({ minLength: 2 }),
      phone: t.Optional(t.String()),
      captchaToken: t.String({ minLength: 1 }),
    })
  })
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
  .post('/admin/email/bulk-resend-teacher-confirmation', bulkResendTeacherConfirmation);

app.listen({
  port: Number(port),
  hostname: '0.0.0.0'
}, () => {
  console.log(`Auth & Identity Service is running on http://${app.server?.hostname}:${app.server?.port}`);
});
