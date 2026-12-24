import { redis, invalidateCachePattern } from './redis';

/** Every saved change is announced here. The notifications socket passes it on, so
 * open screens refresh by themselves. Only the area is sent, never the data. */
export const LIVE_CHANNEL = 'live:changes';

type Role = 'ADMIN' | 'TEACHER' | 'STUDENT';
export type LiveChange = { type: 'changed'; area: string; roles: Role[]; actorId: string | null };

// Writes that change nothing another screen shows, or that have their own live channel.
const IGNORED = /upload|\/preview$|\/cheat-log$|\/progress$|\/order$|^\/student\/.*\/join$|\/test$|^\/(webhooks|classroom|whiteboard|inbox|notifications|chat|api|polls)\b|^\/auth\/(session|logout|activate|forgot|reset|resend)|\/ai\//;
const STAFF_AREAS = new Set(['leaves', 'plans', 'payroll', 'pay-profiles', 'teacher-payments', 'payout-details', 'tasks', 'almira', 'student-care']);
const ADMIN_AREAS = new Set(['registrations', 'teacher-applications', 'audit-logs', 'whatsapp', 'email', 'auth-users', 'face-profiles', 'counselling-bookings', 'contact', 'leads', 'staff', 'expenses', 'visitors']);
const TIMETABLE_AREAS = new Set(['batches', 'classes', 'cohorts', 'schedules', 'schedule', 'timetable-generator', 'leaves', 'students', 'teachers', 'users', 'academic-sessions', 'batch-change-requests', 'attendance']);

/** Which area a write touched, and which portals should hear about it. Null = nobody. */
export function describeChange(pathname: string): { area: string; roles: Role[] } | null {
  if (IGNORED.test(pathname) || pathname.startsWith('/student/study-tasks')) return null; // a student's own list
  const [first, second] = pathname.split('/').filter(Boolean);
  if (!first) return null;
  const scoped = ['admin', 'teacher', 'student', 'public', 'auth', 'site-content'].includes(first);
  const area = (scoped ? second : first) || first;
  if (first === 'student') return { area, roles: ['ADMIN', 'TEACHER'] };
  if (first === 'public' || ADMIN_AREAS.has(area)) return { area, roles: ['ADMIN'] };
  if (STAFF_AREAS.has(area)) return { area, roles: ['ADMIN', 'TEACHER'] };
  return { area, roles: ['ADMIN', 'TEACHER', 'STUDENT'] };
}

function subjectOf(header: string | null): string | null {
  try { return JSON.parse(Buffer.from(header!.split('.')[1], 'base64url').toString()).sub ?? null; } catch { return null; }
}

export async function announceChange(change: Omit<LiveChange, 'type'>) {
  if (redis.status !== 'ready') return; // a save never waits for Redis to come back
  try {
    if (TIMETABLE_AREAS.has(change.area)) await invalidateCachePattern('schedule:*');
    if (change.area === 'exams' || change.area === 'batches') await invalidateCachePattern('exams:*');
    await redis.publish(LIVE_CHANNEL, JSON.stringify({ type: 'changed', ...change }));
  } catch (err: any) {
    console.warn('[Live] Could not announce a change:', err?.message);
  }
}

/** Elysia `onAfterHandle` hook: announces a write once it has succeeded. */
export async function announceWrites({ request, response, set }: any) {
  if (request.method === 'GET' || request.method === 'OPTIONS' || request.method === 'HEAD') return;
  if (Number(set.status ?? 200) >= 400 || response?.success === false) return;
  const change = describeChange(new URL(request.url).pathname);
  // The handler has already verified this token, so its subject can be trusted.
  if (change) await announceChange({ ...change, actorId: subjectOf(request.headers.get('authorization')) });
}

/** Should this change be passed to this person? The one who made it always gets it, for their other tabs. */
export function hears(change: LiveChange, user: { id: string; roles: string[] }) {
  return change.actorId === user.id || change.roles.some((r) => user.roles.includes(r));
}
