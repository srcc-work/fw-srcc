import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/students", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=People Directory", { timeout: 20000 });
} catch {
    console.log("students title selector never appeared, waiting flat 8s instead");
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-students-live.png", fullPage: true });
console.log("students errors:", JSON.stringify(page.errors));
console.log("students url:", page.url());

await page.goto("http://localhost:3109/teachers", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=People Directory", { timeout: 20000 });
} catch {
    console.log("teachers title selector never appeared, waiting flat 8s instead");
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-teachers-live.png", fullPage: true });
console.log("teachers errors:", JSON.stringify(page.errors));
console.log("teachers url:", page.url());

await browser.close();
