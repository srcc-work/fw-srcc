import { API, PORTAL, ROLE } from "./config.js";

export const PORTAL_NAME = ROLE === "ADMIN" ? "admin portal" : "teacher portal";
const COOKIE = ROLE === "ADMIN" ? "admin-at" : "host-at"; // set by the portal at sign-in

/** Uses the sign-in from the portal, so this extension never sees a password. */
async function token() {
  const jar = new Map((await chrome.cookies.getAll({ url: PORTAL })).map((c) => [c.name, c.value]));
  let raw = jar.get(COOKIE) ?? "";
  if (!raw) for (let i = 0; jar.has(`${COOKIE}.${i}`); i++) raw += jar.get(`${COOKIE}.${i}`);
  try {
    const s = JSON.parse(decodeURIComponent(raw));
    if (s.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now() + 5000)) return s.access_token;
  } catch { /* not signed in */ }
  throw new SignInError();
}
export class SignInError extends Error { constructor() { super(`Sign in to the ${PORTAL_NAME} first.`); } }

export async function call(method, path, body, timeout = 30000) {
  const headers = { Authorization: `Bearer ${await token()}` };
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined, signal: AbortSignal.timeout(timeout) });
  } catch (err) { throw new Error(err.name === "TimeoutError" ? "This took too long. Please try again." : "Could not reach SRCC. Check your internet connection."); }
  if (res.status === 401) throw new SignInError();
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}
