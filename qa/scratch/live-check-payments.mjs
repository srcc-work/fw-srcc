import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/payments", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=Payments", { timeout: 20000 });
} catch {
    console.log("title selector never appeared, waiting flat 8s instead");
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-payments-live.png", fullPage: true });
console.log("payments errors:", JSON.stringify(page.errors));
console.log("payments url:", page.url());

const teacherTab = page.locator("text=Teacher Payouts").first();
if (await teacherTab.count() > 0) {
    await teacherTab.click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: "../screenshots/admin/admin-payments-teacher-live.png", fullPage: true });
    console.log("teacher payouts errors:", JSON.stringify(page.errors));
}

await browser.close();
