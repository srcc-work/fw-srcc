import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/schedule", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=Schedule", { timeout: 20000 });
} catch {
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1200);
await page.getByRole("button", { name: "List" }).click();
await page.waitForTimeout(1000);
await page.screenshot({ path: "../screenshots/admin/admin-schedule-list-live.png", fullPage: true });
console.log("schedule list errors:", JSON.stringify(page.errors));
await browser.close();
