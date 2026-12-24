import { PORTAL } from "./config.js";

/** Meeting sites the teacher may add in Settings. Their addresses are invisible to us until then. */
export const MEETINGS = ["https://meet.google.com/*", "https://*.zoom.us/*"];

export function isClassPage(address) {
  let u; try { u = new URL(address); } catch { return false; }
  if (u.origin === PORTAL) return u.pathname.startsWith("/classroom/");
  if (u.hostname === "meet.google.com") return /^\/[a-z]{3,4}-[a-z]{3,4}-[a-z]{3,4}\/?$/.test(u.pathname);
  return /(^|\.)zoom\.us$/.test(u.hostname) && /^\/(wc|j|s)\//.test(u.pathname);
}

/** True while a class or meeting is open in any window. Chrome gives an address only for sites we have permission for. */
export async function teachingNow() {
  return (await chrome.tabs.query({})).some((t) => isClassPage(t.pendingUrl || "") || isClassPage(t.url || ""));
}

export const DEFAULTS = { reminders: true, badge: true };
export const settings = async () => ({ ...DEFAULTS, ...(await chrome.storage.local.get(Object.keys(DEFAULTS))) });
