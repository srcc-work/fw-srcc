import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/enrollment", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=Enrollment", { timeout: 20000 });
} catch {
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-enrollment-live.png", fullPage: true });
console.log("enrollment registrations errors:", JSON.stringify(page.errors));

await page.getByRole("button", { name: "Career Counselling" }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: "../screenshots/admin/admin-enrollment-counselling-live.png", fullPage: true });
console.log("enrollment counselling errors:", JSON.stringify(page.errors));
console.log("url:", page.url());

await browser.close();
