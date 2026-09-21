// Local stand-in for nginx/gateway.conf's routing table, since Docker/WSL are both
// unavailable in this dev environment (no way to run the real nginx container).
// Mirrors nginx/nginx.conf's location blocks 1:1, just pointing at each service's
// actual local dev port (3111/3002/3003/3004/3005) instead of docker service names.
const AUTH = "http://localhost:3111";
const SCHEDULING = "http://localhost:3002";
const CHAT = "http://localhost:3003";
const EXAM = "http://localhost:3004";
const RECORDING = "http://localhost:3005";

const EXAM_RE = /^\/(exams|exam|student\/exams|teacher\/exams|teacher\/submissions|student\/progress|student\/poll-insights|submissions)/;
const RECORDING_RE = /^\/(api\/start-recording|api\/active-recordings|api\/recording-incident|api\/recording-incidents\/|api\/cancel-participant-queue|api\/client-recording\/|recordings\/metadata|recordings\/session\/)/;
const CHAT_RE = /^\/(chat\/|whiteboard\/|webhooks\/|notifications|inbox\/|classroom\/|polls\/)/;
const PARTICIPANTS_RE = /participants/;
const AUTH_ADMIN_RE = /^\/admin\/(audit-logs|teacher-applications|users\/|email-settings|email-logs|email\/|auth-users)/;

function targetFor(pathname: string): string {
  if (pathname.startsWith("/auth/")) return AUTH;
  if (AUTH_ADMIN_RE.test(pathname)) return AUTH;
  if (EXAM_RE.test(pathname)) return EXAM;
  if (RECORDING_RE.test(pathname)) return RECORDING;
  if (CHAT_RE.test(pathname)) return CHAT;
  if (PARTICIPANTS_RE.test(pathname)) return SCHEDULING;
  return SCHEDULING; // default route
}

type WsData = { target: string; upstream: WebSocket | null; queue: (string | ArrayBuffer)[] };

const server = Bun.serve<WsData, {}>({
  port: 3101,
  idleTimeout: 0,
  async fetch(req, srv) {
    const url = new URL(req.url);
    console.log(`[dev-gateway] ${req.method} ${url.pathname}${url.search} upgrade=${req.headers.get("upgrade") || "-"}`);

    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": req.headers.get("origin") || "*",
          "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type, apikey, x-client-info, x-supabase-api-version",
          "Access-Control-Allow-Credentials": "true",
        },
      });
    }

    // WebSocket upgrade requests (chat/notifications/classroom streams) can't
    // go through the plain fetch-proxy path below - a normal HTTP response
    // there fails the browser's handshake instantly, which was causing every
    // WS hook (useChat, useNotifications, classroom) to reconnect-loop
    // forever. Upgrade the client connection here instead, then open a real
    // WebSocket to the actual upstream service and relay frames both ways.
    if (req.headers.get("upgrade")?.toLowerCase() === "websocket") {
      const target = targetFor(url.pathname).replace(/^http/, "ws") + url.pathname + url.search;
      const upgraded = srv.upgrade(req, { data: { target, upstream: null, queue: [] } });
      return upgraded ? undefined : new Response("WebSocket upgrade failed", { status: 400 });
    }

    const target = targetFor(url.pathname) + url.pathname + url.search;
    const upstream = await fetch(target, {
      method: req.method,
      headers: req.headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer(),
    });

    const headers = new Headers(upstream.headers);
    headers.delete("access-control-allow-origin");
    headers.delete("access-control-allow-methods");
    headers.delete("access-control-allow-headers");
    headers.delete("access-control-allow-credentials");
    headers.set("Access-Control-Allow-Origin", req.headers.get("origin") || "*");
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, apikey, x-client-info, x-supabase-api-version");
    headers.set("Access-Control-Allow-Credentials", "true");

    return new Response(upstream.body, { status: upstream.status, headers });
  },
  websocket: {
    open(ws) {
      const upstream = new WebSocket(ws.data.target);
      ws.data.upstream = upstream;
      upstream.onopen = () => {
        for (const msg of ws.data.queue) upstream.send(msg as any);
        ws.data.queue.length = 0;
      };
      upstream.onmessage = (event) => {
        try {
          ws.send(event.data as any);
        } catch {}
      };
      upstream.onclose = () => {
        try {
          ws.close();
        } catch {}
      };
      upstream.onerror = () => {
        try {
          ws.close();
        } catch {}
      };
    },
    message(ws, message) {
      const upstream = ws.data.upstream;
      if (upstream && upstream.readyState === WebSocket.OPEN) {
        upstream.send(message as any);
      } else {
        ws.data.queue.push(message as any);
      }
    },
    close(ws) {
      try {
        ws.data.upstream?.close();
      } catch {}
    },
  },
});

console.log(`[dev-gateway] listening on http://localhost:${server.port} -> auth:3111 scheduling:3002 chat:3003 exam:3004 recording:3005 (HTTP + WS proxy)`);
