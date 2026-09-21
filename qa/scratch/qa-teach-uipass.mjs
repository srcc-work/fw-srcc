import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./teacher1-session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    proxy: { server: "http://127.0.0.1:8899", bypass: "localhost,127.0.0.1" },
});
await context.addCookies([
    { name: "host-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
]);
const page = await context.newPage();
const errors = [];
page.on("pageerror", (err) => errors.push(`[pageerror] ${String(err)}`));
page.on("response", (res) => { if (res.status() >= 500) errors.push(`[http ${res.status()}] ${res.url()}`); });

async function shot(url, name, opts = {}) {
    try {
        await page.goto(`http://localhost:3107${url}`, { waitUntil: "domcontentloaded" });
    } catch (e) {
        console.log("goto warn:", name, String(e).slice(0, 120));
    }
    await page.waitForTimeout(opts.wait ?? 4500);
    await page.screenshot({ path: `teach-uipass-${name}.png`, fullPage: opts.fullPage ?? true });
    console.log("shot ok:", name);
}

await shot("/", "dashboard");
await shot("/notifications", "notifications");
await shot("/schedule", "schedule");
await shot("/batches", "batches");
await shot("/exercises", "exercises");
await shot("/students", "students");
await shot("/attendance", "attendance");
await shot("/course-plans", "course-plans");
await shot("/profile", "profile");
await shot("/earnings", "earnings");

console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
