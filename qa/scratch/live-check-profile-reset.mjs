import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/profile", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=Send reset link", { timeout: 20000 });
} catch {
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1000);
await page.getByRole("button", { name: "Send reset link" }).click();
try {
    await page.waitForSelector("text=Sent", { timeout: 8000 });
    console.log("toast appeared: Sent");
} catch {
    console.log("no 'Sent' toast appeared within timeout");
}
await page.waitForTimeout(500);
await page.screenshot({ path: "../screenshots/admin/admin-profile-reset-toast-live.png" });
console.log("profile reset errors:", JSON.stringify(page.errors));
await browser.close();
