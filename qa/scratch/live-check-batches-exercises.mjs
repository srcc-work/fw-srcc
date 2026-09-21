import { newCtx, loadSession } from "./lib-helpers.mjs";

const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/batches", { waitUntil: "domcontentloaded" });
// First-compile + auth-resolve can take a while in dev - wait for the page
// title text or give it a generous fixed window rather than a short one.
try {
    await page.waitForSelector("text=Batches & Sections", { timeout: 20000 });
} catch {
    console.log("title selector never appeared, waiting flat 8s instead");
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-batches-live.png", fullPage: true });
console.log("batches errors:", JSON.stringify(page.errors));
console.log("batches url:", page.url());

const scheduleBtn = page.locator("text=View Weekly Schedule").first();
const count = await scheduleBtn.count();
console.log("schedule buttons found:", count);
if (count > 0) {
    await scheduleBtn.click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: "../screenshots/admin/admin-batches-drawer-live.png", fullPage: true });
    console.log("drawer errors:", JSON.stringify(page.errors));
}

await page.goto("http://localhost:3109/exercises", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
await page.screenshot({ path: "../screenshots/admin/admin-exercises-live.png", fullPage: true });
console.log("exercises errors:", JSON.stringify(page.errors));

await browser.close();
