"use client";

import { GoTrueClient } from "@supabase/gotrue-js";

const AUTH_STORAGE_KEY = "host-at";

// Cookie-backed session storage (was localStorage) - same "readable by any
// JS on this page" exposure either way, but a cookie isn't the first thing a
// generic "dump everything in localStorage" XSS payload greps for by key
// name, and it can be cleared host-wide via a server Set-Cookie later if
// that's ever needed. Deliberately host-scoped only (no `domain=` attribute)
// - NOT shared across sibling subdomains, same isolation storageKey
// already gave each portal's session.
// Kept well under browsers' ~4096-byte per-cookie cap (name + value +
// attributes all count) -- a multi-role account with more than one linked
// OAuth identity (e.g. email + Google) produces a session JSON that can
// exceed that cap, and `document.cookie = ...` silently no-ops past it
// with no error. Confirmed this was bouncing exactly such an account back
// to login on every full page load: the cookie was simply never written.
const MAX_COOKIE_CHUNK_SIZE = 3600;

const cookieStorage = {
  getItem: (key: string): string | null => {
    if (typeof document === "undefined") return null;
    const escapedKey = key.replace(/[-.]/g, "\\$&");
    const single = document.cookie.match(new RegExp("(?:^|; )" + escapedKey + "=([^;]*)"));
    if (single) return decodeURIComponent(single[1]);
    // Chunked form (key.0, key.1, ...) -- concatenate the raw (still
    // percent-encoded) pieces before decoding once, so a multi-byte
    // escape sequence split across a chunk boundary decodes correctly.
    const rawChunks: string[] = [];
    for (let i = 0; ; i++) {
      const match = document.cookie.match(new RegExp("(?:^|; )" + escapedKey + "\\." + i + "=([^;]*)"));
      if (!match) break;
      rawChunks.push(match[1]);
    }
    return rawChunks.length ? decodeURIComponent(rawChunks.join("")) : null;
  },
  setItem: (key: string, value: string): void => {
    if (typeof document === "undefined") return;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    // Clear any prior base/chunked cookie state first -- a session that
    // shrinks between writes must not leave stale chunk tails behind.
    cookieStorage.removeItem(key);
    const encoded = encodeURIComponent(value);
    if (encoded.length <= MAX_COOKIE_CHUNK_SIZE) {
      document.cookie = `${key}=${encoded}; path=/; max-age=31536000; SameSite=Lax${secure}`;
      return;
    }
    for (let i = 0, offset = 0; offset < encoded.length; offset += MAX_COOKIE_CHUNK_SIZE, i++) {
      const chunk = encoded.slice(offset, offset + MAX_COOKIE_CHUNK_SIZE);
      document.cookie = `${key}.${i}=${chunk}; path=/; max-age=31536000; SameSite=Lax${secure}`;
    }
  },
  removeItem: (key: string): void => {
    if (typeof document === "undefined") return;
    document.cookie = `${key}=; path=/; max-age=0`;
    const escapedKey = key.replace(/[-.]/g, "\\$&");
    for (let i = 0; i < 20; i++) {
      if (!new RegExp("(?:^|; )" + escapedKey + "\\." + i + "=").test(document.cookie)) break;
      document.cookie = `${key}.${i}=; path=/; max-age=0`;
    }
  },
};

// One-time cleanup: pre-migration sessions left the token sitting in
// localStorage under this same key - Supabase never touches it again once
// `storage` below points at cookies instead, so it'd otherwise linger
// forever as stale, unused data on every already-logged-in browser.
if (typeof window !== "undefined") {
  try {
    if (window.localStorage.getItem(AUTH_STORAGE_KEY) !== null) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // localStorage can throw in a locked-down/private-browsing context -
    // nothing to clean up if we can't even read it.
  }
}

// Bootstraps an evaluation-class session (EvaluationPage's Join Classroom
// button) directly into storage, bypassing supabase.setSession() entirely.
// setSession() always calls GoTrue's real /user endpoint to validate a
// not-yet-expired token before considering the session established (see
// gotrue-js's _setSession) - that always fails for an eval token, since the
// shadow "teacher" behind it has no real auth.users row, and _setSession
// swallows the failure into a null session with no error thrown. The result:
// setSession() appeared to succeed (no exception), but never actually
// persisted anything, so the classroom page's own getSession() call found
// nothing and bounced to login every time - confirmed via a real end-to-end
// Playwright run against a real prod eval link.
//
// getSession() itself never makes a network call for a non-expired token -
// it only checks the stored object has access_token/refresh_token/expires_at
// keys (see gotrue-js's _isValidSession) - so writing a correctly-shaped
// session straight into the same storage this client already reads from
// works with zero risk of hitting the same dead-end.
export function setEvaluationSession(token: string) {
  const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  const session = {
    access_token: token,
    // Never actually sent anywhere unless the SDK's background refresh timer
    // fires, which it won't inside a class's lifetime (the eval token itself
    // is valid for 7 days) - see the comment above for why there's no real
    // refresh token to use here.
    refresh_token: "evaluation-session-no-refresh",
    expires_at: payload.exp,
    expires_in: payload.exp - Math.floor(Date.now() / 1000),
    token_type: "bearer",
    user: {
      id: payload.id,
      email: payload.email,
      user_metadata: payload.user_metadata,
      app_metadata: { provider: "evaluation" },
      aud: "authenticated",
      role: "authenticated",
    },
  };
  cookieStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export const supabase = new GoTrueClient({
  url: (process.env.NEXT_PUBLIC_GOTRUE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) + "/auth/v1" || "",
  headers: {
    Authorization: `Bearer ${process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""}`,
    apikey: process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  },
  storageKey: AUTH_STORAGE_KEY,
  storage: cookieStorage
});

export function getWsBaseUrl() {
  if (process.env.NEXT_PUBLIC_WS_BASE_URL) return process.env.NEXT_PUBLIC_WS_BASE_URL;
  if (typeof window !== "undefined") {
    const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (isLocal) return `ws://${window.location.hostname}:3101`;
    return "wss://srcc-gateway.onrender.com";
  }
  return "ws://localhost:3101";
}

export function getApiBaseUrl() {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
  if (typeof window !== "undefined") {
    const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    if (isLocal) return `http://${window.location.hostname}:3101`;
    return "https://srcc-gateway.onrender.com";
  }
  return "http://localhost:3101";
}

export function getLoginUrl() {
  if (process.env.NEXT_PUBLIC_AUTH_URL) return process.env.NEXT_PUBLIC_AUTH_URL;
  if (typeof window !== "undefined") {
    const hostname = window.location.hostname;
    const protocol = window.location.protocol;
    if (hostname === "localhost" || hostname === "127.0.0.1") return `http://${hostname}:3106`;
    if (hostname.includes("teach")) return `${protocol}//${hostname.replace("teach", "login")}`;
  }
  return "http://localhost:3106";
}

// Minimum 3 minutes before we give up on a request - cold starts on the
// Render free tier regularly take longer than a "normal" API timeout would allow.
const DEFAULT_TIMEOUT_MS = 3 * 60 * 1000;

async function doApiFetch(path: string, token: string, init?: RequestInit) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      signal: init?.signal ?? controller.signal,
      headers: {
        // The browser sets the type itself for file uploads.
        ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        Authorization: `Bearer ${token}`,
        ...(init?.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function apiFetch(path: string, token: string, init?: RequestInit) {
  let { res, data } = await doApiFetch(path, token, init);

  // A stale/expired access token gets exactly one self-heal attempt here
  // instead of the caller (often a polling useSWR hook with refreshInterval)
  // just hammering the API with the same dead token forever -- confirmed
  // live on admin's identical apiFetch: a dashboard tab left open past its
  // token's expiry kept logging "token is expired" on every poll
  // indefinitely, since nothing ever refreshed or redirected.
  const looksExpired = res.status === 401 || (typeof data?.error === "string" && /token is expired|invalid JWT|Unauthorized/i.test(data.error));
  if (looksExpired) {
    const { data: refreshed, error: refreshError } = await supabase.refreshSession();
    if (!refreshError && refreshed.session?.access_token) {
      ({ res, data } = await doApiFetch(path, refreshed.session.access_token, init));
    } else {
      await supabase.signOut();
      window.location.href = getLoginUrl();
      throw new Error("Session expired. Redirecting to login.");
    }
  }

  if (!res.ok || data.success === false) {
    let errMsg = data.error || `Request failed: ${res.status}`;
    if (data.details) errMsg += " - " + JSON.stringify(data.details);
    throw new Error(errMsg);
  }
  return data;
}

export function rewriteAssetUrl(url?: string) {
  if (!url) return "";
  if (url.startsWith("/")) return url;
  
  const apiBase = getApiBaseUrl();
  const s3Endpoint = process.env.NEXT_PUBLIC_S3_ENDPOINT || 'https://kooky-quickness-moisture.ngrok-free.dev';
  
  // If the URL is trying to hit localhost:8080 (legacy/hardcoded) or an S3 endpoint that needs proxying
  if (url.includes("localhost:8080") || url.includes("localhost:4566") || url.includes("ngrok-free.dev") || url.includes(".s3.")) {
    // Swap the problematic part with our API base
    if (url.includes("localhost:8080")) return url.replace("http://localhost:8080", apiBase);
    if (url.includes("localhost:4566")) return url.replace("http://localhost:4566", apiBase);
    if (s3Endpoint && url.includes(s3Endpoint)) return url.replace(s3Endpoint, apiBase);
  }
  return url;
}
