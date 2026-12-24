import { verifyToken, type AuthUser } from '../../shared/authMiddleware';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Role = 'ADMIN' | 'TEACHER' | 'STUDENT';
type Ctx = { user: AuthUser; body: any; params: any; query: any };

/** Wraps a handler with role check + uniform error shape. Unexpected errors are
 * logged and returned as a generic message, never as raw database text. */
export function route(roles: Role[], fn: (ctx: Ctx) => Promise<Record<string, unknown>>) {
  return async ({ headers, body, params, query, set }: any) => {
    try {
      const user = await verifyToken(headers['authorization']);
      if (!user.roles.some((r) => roles.includes(r))) throw new HttpError(403, 'You do not have access to this.');
      return { success: true, ...(await fn({ user, body: body ?? {}, params: params ?? {}, query: query ?? {} })) };
    } catch (err: any) {
      if (err instanceof HttpError) { set.status = err.status; return { success: false, error: err.message }; }
      if (String(err?.message).startsWith('Unauthorized')) { set.status = 401; return { success: false, error: err.message }; }
      const code = err?.code ?? err?.cause?.code;
      if (code === '23505') { set.status = 409; return { success: false, error: 'That already exists.' }; }
      if (code === '23503') { set.status = 409; return { success: false, error: 'This is still in use, or refers to something that no longer exists.' }; }
      if (code === '22P02') { set.status = 400; return { success: false, error: 'Invalid id.' }; }
      console.error('Request failed:', err);
      set.status = 500;
      return { success: false, error: 'Something went wrong. Please try again.' };
    }
  };
}

export function text(value: unknown, label: string, { required = false, max = 200 } = {}): string | null {
  const v = value == null ? '' : String(value).trim();
  if (!v) { if (required) throw new HttpError(400, `${label} is required.`); return null; }
  if (v.length > max) throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  return v;
}

export const requiredText = (value: unknown, label: string, max = 200) => text(value, label, { required: true, max })!;

export function isoDate(value: unknown, label: string): string {
  const v = String(value ?? '');
  const d = new Date(`${v}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    throw new HttpError(400, `${label} must be a valid date.`);
  }
  return v;
}

export function dateRange(body: any): { startDate: string; endDate: string } {
  const startDate = isoDate(body.startDate, 'Start date');
  const endDate = isoDate(body.endDate, 'End date');
  if (endDate < startDate) throw new HttpError(400, 'End date cannot be before the start date.');
  return { startDate, endDate };
}

export function hhmm(value: unknown, label: string): string {
  const v = String(value ?? '').slice(0, 5);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new HttpError(400, `${label} must be a valid time.`);
  return v;
}

export function rupees(value: unknown, label: string, { min = 0, max = 10_000_000 } = {}): number {
  const n = value === '' || value == null ? NaN : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${label} must be a whole amount from ₹${min} to ₹${max.toLocaleString('en-IN')}.`);
  return n;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  if (!allowed.includes(value as T)) throw new HttpError(400, `${label} must be one of: ${allowed.join(', ')}.`);
  return value as T;
}

const IST_MS = 5.5 * 3600_000;
export const todayIST = () => new Date(Date.now() + IST_MS).toISOString().slice(0, 10);
export const istDate = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
/** Instant at which the given IST calendar date + "HH:MM" occurs. */
export const istInstant = (date: string, time = '00:00') => new Date(new Date(`${date}T${time}:00Z`).getTime() - IST_MS);
export const addDays = (date: string, n: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
