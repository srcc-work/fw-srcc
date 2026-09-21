import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/notifications", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=Notifications", { timeout: 20000 });
} catch {
    console.log("title selector never appeared, waiting flat 8s instead");
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-notifications-live.png", fullPage: true });
console.log("notifications errors:", JSON.stringify(page.errors));
console.log("notifications url:", page.url());

await browser.close();
