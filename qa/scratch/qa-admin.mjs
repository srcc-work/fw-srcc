import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./admin-session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([
    { name: "admin-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
]);
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(`[console] ${msg.text()}`); });
page.on("pageerror", (err) => errors.push(`[pageerror] ${String(err)}`));
page.on("requestfailed", (req) => errors.push(`[requestfailed] ${req.method()} ${req.url()} - ${req.failure()?.errorText}`));
page.on("response", (res) => { if (res.status() >= 400) errors.push(`[http ${res.status()}] ${res.url()}`); });

const pages = [
    "dashboard", "enrollment", "students", "teachers", "career-applications",
    "batches", "cohorts", "courses", "schedule", "recordings", "attendance",
    "exercises", "doubts", "payments", "payroll", "promo-codes",
    "certificates", "library", "referral", "site-content", "broadcasts",
    "chat", "notifications", "audit-logs", "email-settings", "platform-status",
    "support-tickets",
];

const results = {};
for (const p of pages) {
    const routeErrors = [];
    const listener = (msg) => { if (msg.type() === "error") routeErrors.push(`[console] ${msg.text()}`); };
    const errListener = (err) => routeErrors.push(`[pageerror] ${String(err)}`);
    const reqListener = (req) => routeErrors.push(`[requestfailed] ${req.method()} ${req.url()} - ${req.failure()?.errorText}`);
    const resListener = (res) => { if (res.status() >= 400) routeErrors.push(`[http ${res.status()}] ${res.url()}`); };
    page.on("console", listener);
    page.on("pageerror", errListener);
    page.on("requestfailed", reqListener);
    page.on("response", resListener);

    try {
        await page.goto(`http://localhost:3109/${p}`, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.waitForTimeout(3500);
        await page.screenshot({ path: `admin-${p}.png`, fullPage: false });
        results[p] = { url: page.url(), errors: [...routeErrors] };
    } catch (e) {
        results[p] = { url: page.url(), errors: [...routeErrors, `[nav-error] ${String(e)}`] };
    }

    page.off("console", listener);
    page.off("pageerror", errListener);
    page.off("requestfailed", reqListener);
    page.off("response", resListener);
}

console.log(JSON.stringify(results, null, 2));
await browser.close();
