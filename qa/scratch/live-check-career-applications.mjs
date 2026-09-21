import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/career-applications", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=Career Applications", { timeout: 20000 });
} catch {
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-career-applications-live.png", fullPage: true });
console.log("career-applications errors:", JSON.stringify(page.errors));
console.log("url:", page.url());

await browser.close();
