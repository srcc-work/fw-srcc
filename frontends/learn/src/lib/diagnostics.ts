// Batched client-side diagnostic reporting — video/audio track loss, LiveKit
// room reconnects, the classroom WS relay dropping, uncaught JS errors, etc.
// Exists so a real incident (a track freezing, audio cutting out, a class
// getting cut short) can be diagnosed by querying client_diagnostics for the
// class instead of reconstructing it after the fact from CloudWatch/LiveKit
// webhooks/DB state, which is slow and often misses purely-client-side
// failure modes entirely.
import { getApiBaseUrl } from "./portal";

type Severity = "info" | "warning" | "error";

type QueuedEvent = {
    classId: string | null;
    participantIdentity?: string | null;
    eventType: string;
    severity: Severity;
    message?: string;
    metadata?: unknown;
    clientTimestamp: number;
};

let currentClassId: string | null = null;
let tokenGetter: (() => string | undefined) | null = null;
const queue: QueuedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const MAX_QUEUE = 200; // hard cap so a runaway error loop can't grow this forever
const FLUSH_DELAY_MS = 3000;
const MAX_BATCH = 50;

// Called once the classroom component has a real classId + session — every
// report before that (e.g. errors on other pages) still gets sent, just with
// classId: null, which the backend accepts.
export function setDiagnosticsContext(classId: string | null, getToken: () => string | undefined) {
    currentClassId = classId;
    tokenGetter = getToken;
}

export function reportDiagnostic(
    eventType: string,
    severity: Severity,
    message?: string,
    metadata?: unknown,
    participantIdentity?: string,
) {
    if (queue.length >= MAX_QUEUE) queue.shift();
    queue.push({
        classId: currentClassId,
        participantIdentity: participantIdentity ?? null,
        eventType,
        severity,
        message,
        metadata,
        clientTimestamp: Date.now(),
    });
    if (!flushTimer) flushTimer = setTimeout(flush, FLUSH_DELAY_MS);
}

async function flush() {
    flushTimer = null;
    if (queue.length === 0) return;
    const token = tokenGetter?.();
    if (!token) {
        // No session yet (e.g. error during initial load) -- try again shortly
        // rather than dropping it, but don't let this loop forever if there's
        // genuinely never going to be a session.
        flushTimer = setTimeout(flush, FLUSH_DELAY_MS);
        return;
    }
    const batch = queue.splice(0, MAX_BATCH);
    try {
        await fetch(`${getApiBaseUrl()}/classroom/diagnostics`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ events: batch }),
        });
    } catch {
        // Best-effort only -- don't requeue on failure. Requeueing during
        // exactly the network trouble this exists to report is how you get
        // unbounded growth; losing a batch here is an acceptable tradeoff.
    }
    if (queue.length > 0) flushTimer = setTimeout(flush, FLUSH_DELAY_MS);
}

let globalHandlersInstalled = false;
export function installGlobalErrorReporting() {
    if (globalHandlersInstalled || typeof window === "undefined") return;
    globalHandlersInstalled = true;
    window.addEventListener("error", (e) => {
        reportDiagnostic("JS_ERROR", "error", e.message, {
            filename: e.filename,
            lineno: e.lineno,
            colno: e.colno,
            stack: e.error?.stack?.slice(0, 2000),
        });
    });
    window.addEventListener("unhandledrejection", (e) => {
        const reason: any = e.reason;
        reportDiagnostic("UNHANDLED_REJECTION", "error", String(reason?.message ?? reason), {
            stack: reason?.stack?.slice(0, 2000),
        });
    });
}
