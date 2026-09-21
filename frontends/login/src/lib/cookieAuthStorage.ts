// Cookie-backed session storage (was localStorage) - same "readable by any
// JS on this page" exposure either way, but a cookie isn't the first thing a
// generic "dump everything in localStorage" XSS payload greps for by key
// name, and it can be cleared host-wide via a server Set-Cookie later if
// that's ever needed. Deliberately host-scoped only (no `domain=` attribute)
// - NOT shared across *.flextudy.in subdomains, same isolation storageKey
// already gave each portal's session.
//
// This used to be a plain in-memory Map - despite the comments above
// describing real cookie behavior, it never touched document.cookie at all,
// so every session was wiped on any full page load/navigation (only this
// app; host/learn/admin's portal.ts all had the real implementation
// below all along). That's a real bug regardless of any one specific report,
// since it breaks session persistence across reloads on auth.flextudy.in.
// Kept well under browsers' ~4096-byte per-cookie cap (name + value +
// attributes all count) -- a multi-role account with more than one linked
// OAuth identity (e.g. email + Google) produces a session JSON that can
// exceed that cap, and `document.cookie = ...` silently no-ops past it
// with no error.
const MAX_COOKIE_CHUNK_SIZE = 3600;

// "Remember me" toggle - module-level flag rather than a setItem() param
// since GoTrueClient's storage adapter interface calls setItem(key, value)
// with a fixed signature, no room for extra args. AuthForm calls
// setRememberMe(checked) once before signInWithPassword(); every cookie
// write after that respects the current flag until changed again.
let rememberMe = true;
export function setRememberMe(value: boolean): void {
  rememberMe = value;
}

export const cookieAuthStorage = {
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
    cookieAuthStorage.removeItem(key);
    const encoded = encodeURIComponent(value);
    // Remember me on: persists a year like before. Off: a session cookie
    // (no max-age at all) - cleared when the browser closes, not just when
    // GoTrue's token would otherwise expire.
    const age = rememberMe ? "; max-age=31536000" : "";
    if (encoded.length <= MAX_COOKIE_CHUNK_SIZE) {
      document.cookie = `${key}=${encoded}; path=/${age}; SameSite=Lax${secure}`;
      return;
    }
    for (let i = 0, offset = 0; offset < encoded.length; offset += MAX_COOKIE_CHUNK_SIZE, i++) {
      const chunk = encoded.slice(offset, offset + MAX_COOKIE_CHUNK_SIZE);
      document.cookie = `${key}.${i}=${chunk}; path=/${age}; SameSite=Lax${secure}`;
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
// cookieAuthStorage is wired in instead, so it'd otherwise linger forever as
// stale, unused data on every already-logged-in browser. Safe to call from
// every createClient() call site in this app (all three share "auth-at").
export function clearLegacyLocalStorageAuth(key: string): void {
  if (typeof window === "undefined") return;
  try {
    if (window.localStorage.getItem(key) !== null) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // localStorage can throw in a locked-down/private-browsing context -
    // nothing to clean up if we can't even read it.
  }
}
