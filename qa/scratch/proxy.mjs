import http from "node:http";
import httpProxy from "http-proxy";

const proxy = httpProxy.createProxyServer({ ws: true, xfwd: true });
proxy.on("error", (err, req, res) => {
    console.error("[proxy error]", err.message);
    if (res && res.writeHead) {
        res.writeHead(502);
        res.end("proxy error: " + err.message);
    }
});

const AUTH = "http://localhost:3111";
const SCHED = "http://localhost:3002";
const CHAT = "http://localhost:3113";
const EXAM = "http://localhost:3114";

function target(url) {
    if (/^\/auth\//.test(url)) return AUTH;
    if (/^\/admin\/(audit-logs|teacher-applications|users\/|email-settings|email-logs|email\/|auth-users)/.test(url)) return AUTH;
    if (/^\/public\/teacher-applications/.test(url)) return AUTH;
    if (/^\/(chat\/|whiteboard\/|webhooks\/|notifications|inbox\/|classroom\/|polls\/)/.test(url)) return CHAT;
    if (/^\/(exams|exam|student\/exams|teacher\/exams|teacher\/submissions|student\/progress|student\/poll-insights|submissions)/.test(url)) return EXAM;
    return SCHED;
}

const server = http.createServer((req, res) => {
    const t = target(req.url);
    proxy.web(req, res, { target: t });
});

server.on("upgrade", (req, socket, head) => {
    const t = target(req.url);
    proxy.ws(req, socket, head, { target: t });
});

server.listen(3101, () => console.log("QA proxy listening on 3101"));
