// Admin-defined public form builder (landing CMS `formdef/<formKey>` rows in
// `landing_sections`): server-side validation of submitted answers against the
// CURRENT definition, extra-answer extraction for the `extra_answers` JSON
// columns, and the recipient/auto-reply emails.
//
// A missing/unseeded definition is never an error - callers just keep their
// legacy hard-coded checks - so a fresh DB or a bad CMS row can't take a public
// form down.
import { db } from './db';
import { landingSections } from './schema';
import { and, eq } from 'drizzle-orm';
import { sendEmail } from './email/sendEmail';

export type FormKey = 'contact' | 'apply' | 'register';

export interface FormFieldDef {
  key: string;
  type: 'text' | 'email' | 'tel' | 'number' | 'textarea' | 'select' | 'multiselect' | 'checkbox' | 'date' | 'file';
  label: string;
  required?: boolean;
  enabled?: boolean;
  core?: boolean;
  options?: { value: string; label: string }[];
}

export interface FormDef {
  fields: FormFieldDef[];
  consentText?: string;
  consentRequired?: boolean;
  recipients?: string[];
  autoReply?: { enabled?: boolean; subject?: string; body?: string };
}

const FORM_LABEL: Record<FormKey, string> = {
  contact: 'Contact enquiry',
  apply: 'Teacher application',
  register: 'Student registration',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TEXT = 5000;

export async function loadFormDef(key: FormKey): Promise<FormDef | null> {
  try {
    const rows = await db.select({ payload: landingSections.payload }).from(landingSections)
      .where(and(eq(landingSections.page, 'formdef'), eq(landingSections.sectionKey, key))).limit(1);
    const payload = rows[0]?.payload as FormDef | undefined;
    if (!payload || !Array.isArray(payload.fields)) return null;
    return payload;
  } catch (err) {
    console.error(`loadFormDef(${key}) failed - continuing without a definition:`, err);
    return null;
  }
}

function isEmpty(v: unknown): boolean {
  if (v == null) return true;
  if (typeof v === 'string') return !v.trim();
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'boolean') return !v;
  return false;
}

export type ValidationResult =
  | { ok: true; extra: Record<string, unknown> }
  | { ok: false; error: string };

/** Validate `answers` (field key -> value) against `def`: required, option
 * membership for select/multiselect, email/number shape, consent. Returns the
 * answers of admin-added (non-core) fields as `extra`. `file` fields are not
 * validated here (uploaded through their own signed-URL flow). */
export function validateAnswers(def: FormDef, answers: Record<string, unknown>): ValidationResult {
  const extra: Record<string, unknown> = {};
  for (const f of def.fields) {
    if (f.enabled === false || f.type === 'file') continue;
    const v = answers[f.key];
    if (f.required && isEmpty(v)) return { ok: false, error: `${f.label} is required.` };
    if (isEmpty(v)) continue;

    switch (f.type) {
      case 'select': {
        // Accept the option's stored value OR its visible label (older clients
        // sent the label for the contact form's `subject`).
        const allowed = (f.options ?? []).flatMap((o) => [o.value, o.label]);
        if (allowed.length && !allowed.includes(String(v))) return { ok: false, error: `${f.label}: "${String(v).slice(0, 60)}" is not an available option.` };
        break;
      }
      case 'multiselect': {
        if (!Array.isArray(v)) return { ok: false, error: `${f.label} must be a list of options.` };
        const allowed = (f.options ?? []).map((o) => o.value);
        const bad = allowed.length ? v.find((x) => !allowed.includes(String(x))) : undefined;
        if (bad !== undefined) return { ok: false, error: `${f.label}: "${String(bad).slice(0, 60)}" is not an available option.` };
        break;
      }
      case 'email':
        if (!EMAIL_RE.test(String(v).trim())) return { ok: false, error: `${f.label} must be a valid email address.` };
        break;
      case 'number':
        if (!Number.isFinite(Number(v))) return { ok: false, error: `${f.label} must be a number.` };
        break;
      case 'checkbox':
        break;
      default:
        if (typeof v !== 'string' && typeof v !== 'number') return { ok: false, error: `${f.label} is invalid.` };
    }

    if (!f.core) {
      extra[f.key] = typeof v === 'string' ? v.trim().slice(0, MAX_TEXT) : Array.isArray(v) ? v.map((x) => String(x).slice(0, 200)) : v;
    }
  }
  if (def.consentRequired && answers.__consent !== true) {
    return { ok: false, error: 'Please accept the consent statement to continue.' };
  }
  return { ok: true, extra };
}

/** Accept `answers` from the body, falling back to the legacy top-level fields
 * so older clients (and admin-side callers) that never send `answers` still
 * validate against the definition. */
export function answersFromBody(body: any): Record<string, unknown> {
  const a = body?.answers;
  if (a && typeof a === 'object' && !Array.isArray(a)) return { ...body, ...a };
  return { ...(body || {}) };
}

function render(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, k) => vars[k] ?? '');
}

function answerLines(def: FormDef | null, answers: Record<string, unknown>): string {
  const fields = def?.fields?.filter((f) => f.enabled !== false && f.type !== 'file') ?? [];
  return fields
    .filter((f) => !isEmpty(answers[f.key]))
    .map((f) => {
      const v = answers[f.key];
      const label = f.options?.length
        ? (Array.isArray(v) ? v : [v]).map((x) => f.options!.find((o) => o.value === String(x))?.label ?? String(x)).join(', ')
        : Array.isArray(v) ? v.join(', ') : String(v);
      return `${f.label}: ${label}`;
    })
    .join('\n');
}

/** Fire-and-forget: notify the configured recipients and send the submitter's
 * auto-reply. Never throws and never delays the HTTP response - a mail
 * failure (or unconfigured Gmail, where sendEmail just logs) must not fail a
 * public submission that already succeeded. */
export function notifyFormSubmission(opts: {
  formKey: FormKey;
  def: FormDef | null;
  answers: Record<string, unknown>;
  submitterName?: string | null;
  submitterEmail?: string | null;
}): void {
  const { formKey, def, answers, submitterName, submitterEmail } = opts;
  if (!def) return;
  void (async () => {
    try {
      const formLabel = FORM_LABEL[formKey];
      const lines = answerLines(def, answers);
      const recipients = (def.recipients ?? []).map((r) => String(r).trim()).filter((r) => EMAIL_RE.test(r));
      for (const to of recipients) {
        await sendEmail({
          to,
          subject: `New ${formLabel.toLowerCase()}${submitterName ? ` from ${submitterName}` : ''}`,
          body: `A new ${formLabel.toLowerCase()} was submitted on the website.\n\n${lines}`,
          replyTo: submitterEmail || undefined,
        });
      }
      const reply = def.autoReply;
      if (reply?.enabled && submitterEmail && EMAIL_RE.test(submitterEmail)) {
        const vars: Record<string, string> = {
          name: submitterName || 'there',
          email: submitterEmail,
          form: formLabel,
          answers: lines,
        };
        for (const [k, v] of Object.entries(answers)) if (typeof v === 'string' || typeof v === 'number') vars[k] = String(v);
        await sendEmail({
          to: submitterEmail,
          subject: render(reply.subject?.trim() || `We received your ${formLabel.toLowerCase()}`, vars),
          body: render(reply.body?.trim() || `Hi {{name}},\n\nThanks - we have received your submission and will be in touch soon.`, vars),
        });
      }
    } catch (err) {
      console.error(`notifyFormSubmission(${formKey}) failed:`, err);
    }
  })();
}
