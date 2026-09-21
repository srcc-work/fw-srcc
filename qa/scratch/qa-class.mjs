import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([
    {
        name: "learn-at",
        value: encodeURIComponent(JSON.stringify(session)),
        domain: "localhost",
        path: "/",
    },
]);
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(`[console] ${msg.text()}`); });
page.on("pageerror", (err) => errors.push(`[pageerror] ${String(err)}`));
page.on("requestfailed", (req) => errors.push(`[requestfailed] ${req.method()} ${req.url()} - ${req.failure()?.errorText}`));
page.on("response", (res) => { if (res.status() >= 400) errors.push(`[http ${res.status()}] ${res.url()}`); });
page.on("crash", () => errors.push("[PAGE CRASHED]"));

async function shot(url, name, opts = {}) {
    await page.goto(`http://localhost:3108${url}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(opts.wait ?? 4000);
    await page.screenshot({ path: `class-${name}.png`, fullPage: opts.fullPage ?? false });
}

await shot("/", "dashboard");
await shot("/courses", "courses");
await shot("/doubts", "doubts");
await shot("/library", "library");
await shot("/certificates", "certificates");
await shot("/referral", "referral");
await shot("/batches", "batches");
await shot("/fees", "fees");

console.log("URL_AFTER_LOAD:", page.url());
console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
