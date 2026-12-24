/** The running study timer. Kept in the browser, so a reload or another page does not stop it. */
export interface Timer { taskId: string; title: string; length: number; ranMs: number; since: number | null }
const KEY = "study-timer";

export function readTimer(): Timer | null {
    try {
        const t = JSON.parse(localStorage.getItem(KEY) ?? "null");
        return t && typeof t.taskId === "string" && typeof t.title === "string" && t.length > 0 && t.ranMs >= 0 && (t.since === null || typeof t.since === "number") ? t : null;
    } catch { return null; }
}
export function writeTimer(t: Timer | null) { try { if (t) localStorage.setItem(KEY, JSON.stringify(t)); else localStorage.removeItem(KEY); } catch { /* private window: it runs until the page is closed */ } }
/** Takes the timer away and returns it, so only one tab saves it. */
export function claimTimer(): Timer | null { const t = readTimer(); writeTimer(null); return t; }
/** Never more than the length chosen: a timer left on overnight is not a night of study. */
export const elapsedMs = (t: Timer, now = Date.now()) => Math.min(t.length * 60_000, t.ranMs + (t.since === null ? 0 : Math.max(0, now - t.since)));
export const minutesDone = (t: Timer) => Math.floor(elapsedMs(t) / 60_000);
