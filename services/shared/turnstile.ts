// Cloudflare Turnstile server-side verification. Used for the one public
// unauthenticated endpoint that isn't a Supabase auth call (teacher lead
// form) — /auth/register, /auth/register-parent, and login/password-reset
// are instead protected by Supabase's OWN native Turnstile integration
// (Authentication -> Attack Protection in the Supabase dashboard), which
// verifies the same captchaToken automatically when it's forwarded into
// supabase-js calls' `options.captchaToken`. No double-verification needed
// there — this helper covers only the non-Supabase-auth case.
const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY;
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export async function verifyTurnstileToken(token: string | undefined, remoteIp?: string): Promise<{ success: boolean; error?: string }> {
  if (!TURNSTILE_SECRET_KEY) {
    // Not configured yet (e.g. local dev before Cloudflare keys are provisioned).
    // Warn loudly instead of silently no-op'ing so this is never mistaken for
    // "captcha is protecting this in prod" when the secret was never set.
    console.warn('[Turnstile] TURNSTILE_SECRET_KEY not set — skipping verification. DO NOT ship to prod like this.');
    return { success: true };
  }
  if (!token || typeof token !== 'string') {
    return { success: false, error: 'Missing captcha token.' };
  }
  if (token === 'SKIP' && process.env.NODE_ENV !== 'production') {
    return { success: true };
  }

  try {
    const body = new URLSearchParams();
    body.set('secret', TURNSTILE_SECRET_KEY);
    body.set('response', token);
    if (remoteIp) body.set('remoteip', remoteIp);

    const res = await fetch(VERIFY_URL, { method: 'POST', body });
    const data = await res.json();
    if (!data.success) {
      return { success: false, error: `Captcha verification failed: ${(data['error-codes'] || []).join(', ') || 'unknown error'}` };
    }
    return { success: true };
  } catch (err: any) {
    console.error('[Turnstile] Verification request failed:', err.message);
    // Fail CLOSED here — unlike rate limiting, a captcha check that silently
    // passes on network failure defeats the entire point of having it.
    return { success: false, error: 'Captcha verification service unavailable. Please try again.' };
  }
}
