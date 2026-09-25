// Minimal dependency-free local gateway for QA - mirrors nginx's real routing
// table (see CLAUDE.md "Service boundaries and routing") so a single
// NEXT_PUBLIC_API_BASE_URL=http://localhost:3101 in a frontend's .env.local
// can reach scheduling/chat/recording without nginx installed locally.
import http from "node:http";

const AUTH = "http://localhost:3111";
const SCHED = "http://localhost:3112";
const CHAT = "http://localhost:3113";
const EXAM = "http://localhost:3114";
const REC = "http://localhost:3115";

function target(url) {
    if (/^\/auth\//.test(url)) return AUTH;
    if (/^\/(exams|exam|student\/exams|teacher\/exams|teacher\/submissions|submissions|student\/progress)/.test(url)) return EXAM;
    if (/^\/api\/(start-recording|stop-recording|.*-track-recording|active-recordings|client-recording)/.test(url)) return REC;
    if (/^\/recordings\/(metadata|session)/.test(url)) return REC;
    if (/^\/(chat\/|whiteboard\/|webhooks\/|notifications|inbox\/|classroom\/|polls\/)/.test(url)) return CHAT;
    return SCHED;
}

const server = http.createServer((req, res) => {
    const base = target(req.url);
    const upstream = new URL(req.url, base);
    const proxyReq = http.request(
        upstream,
        { method: req.method, headers: { ...req.headers, host: upstream.host } },
        (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(res);
        },
    );
    proxyReq.on("error", (err) => {
        console.error("[gateway] upstream error", err.message);
        if (!res.headersSent) res.writeHead(502);
        res.end("gateway error: " + err.message);
    });
    req.pipe(proxyReq);
});

server.on("upgrade", (req, socket, head) => {
    const base = target(req.url);
    const upstream = new URL(req.url, base.replace("http://", "ws://"));
    const proxyReq = http.request({
        hostname: upstream.hostname,
        port: upstream.port,
        path: upstream.pathname + upstream.search,
        headers: { ...req.headers, host: upstream.host },
        method: req.method,
    });
    proxyReq.on("upgrade", (proxyRes, proxySocket) => {
        socket.write(
            `HTTP/1.1 101 Switching Protocols\r\n` +
                Object.entries(proxyRes.headers).map(([k, v]) => `${k}: ${v}`).join("\r\n") +
                "\r\n\r\n",
        );
        proxySocket.pipe(socket);
        socket.pipe(proxySocket);
    });
    proxyReq.on("error", (err) => console.error("[gateway] ws upstream error", err.message));
    proxyReq.end();
});

server.listen(3101, () => console.log("[gateway] listening on :3101 -> auth:3111 sched:3112 chat:3113 exam:3114 rec:3115"));
