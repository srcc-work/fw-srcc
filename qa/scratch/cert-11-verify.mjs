import { chromium } from "playwright";

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`[pageerror] ${e}`));
page.on("response", (r) => { if (r.status() >= 500) errors.push(`[http ${r.status()}] ${r.url()}`); });

await page.goto("http://localhost:3110/verify/v_OV9SycJIlQ", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
await page.screenshot({ path: "cert-11-verify-valid.png", fullPage: true });
console.log("VALID page body (first 400):", (await page.textContent("body"))?.slice(0, 400));

await page.goto("http://localhost:3110/verify/this-code-does-not-exist-123", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.screenshot({ path: "cert-12-verify-invalid.png", fullPage: true });
console.log("INVALID page body (first 400):", (await page.textContent("body"))?.slice(0, 400));

console.log("ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
