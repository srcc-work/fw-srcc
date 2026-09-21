import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./admin-session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" }]);
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(`[console] ${msg.text()}`); });
page.on("pageerror", (err) => errors.push(`[pageerror] ${String(err)}`));
page.on("response", (res) => { if (res.status() >= 400 && !res.url().includes("support")) errors.push(`[http ${res.status()}] ${res.url()}`); });

await page.goto("http://localhost:3109/dashboard", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
await page.screenshot({ path: "admin-dashboard-post-removal.png" });

const navText = await page.locator("nav").first().innerText().catch(() => "");
console.log("HAS_SUPPORT_TICKETS_IN_NAV:", navText.includes("Support Tickets"));

await page.goto("http://localhost:3109/support-tickets", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2000);
console.log("SUPPORT_TICKETS_ROUTE_STATUS_URL:", page.url());
await page.screenshot({ path: "admin-support-tickets-removed.png" });

await page.goto("http://localhost:3109/notifications", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.screenshot({ path: "admin-notifications-post-removal.png" });

console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
