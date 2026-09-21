import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./class-check-session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([
    { name: "learn-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
]);
const page = await context.newPage();
const errors = [];
page.on("pageerror", (err) => errors.push(`[pageerror] ${String(err)}`));
page.on("response", (res) => { if (res.status() >= 400) errors.push(`[http ${res.status()}] ${res.url()}`); });

async function shot(url, name) {
    await page.goto(`http://localhost:3108${url}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4500);
    await page.screenshot({ path: `class-check-${name}.png`, fullPage: true });
}

await shot("/", "dashboard");
await shot("/batches", "batches");
await shot("/chat", "chat");
await shot("/notifications", "notifications");

console.log("URL_AFTER_LOAD:", page.url());
console.log("ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
