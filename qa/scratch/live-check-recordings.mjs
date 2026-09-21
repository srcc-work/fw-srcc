import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/recordings", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=Recordings", { timeout: 20000 });
} catch {
    console.log("title selector never appeared, waiting flat 8s instead");
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-recordings-live.png", fullPage: true });
console.log("recordings errors:", JSON.stringify(page.errors));
console.log("recordings url:", page.url());

await browser.close();
