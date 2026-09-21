import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./qa-student-session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
await context.addCookies([{ name: "learn-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" }]);
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`[pageerror] ${e}`));
page.on("response", (r) => { if (r.status() >= 500) errors.push(`[http ${r.status()}] ${r.url()}`); });

await page.goto("http://localhost:3108/certificates", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(8000);
await page.screenshot({ path: "cert-10-student-page.png", fullPage: true });

console.log("URL:", page.url());
console.log("BODY (first 400):", (await page.textContent("body"))?.slice(0, 400));
console.log("ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
