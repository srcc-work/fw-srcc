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
page.on("response", (res) => { if (res.status() >= 400) errors.push(`[http ${res.status()}] ${res.url()}`); });
for (const p of ["teachers", "batches", "students"]) {
    await page.goto(`http://localhost:3109/${p}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `admin-${p}-fixed.png` });
}
console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
