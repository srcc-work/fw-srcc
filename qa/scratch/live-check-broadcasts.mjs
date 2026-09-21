import { newCtx, loadSession } from "./lib-helpers.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goto("http://localhost:3109/broadcasts", { waitUntil: "domcontentloaded" });
try {
    await page.waitForSelector("text=Broadcasts", { timeout: 20000 });
} catch {
    console.log("title selector never appeared, waiting flat 8s instead");
    await page.waitForTimeout(8000);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: "../screenshots/admin/admin-broadcasts-compose-live.png", fullPage: true });
console.log("broadcasts compose errors:", JSON.stringify(page.errors));

await page.getByRole("button", { name: "History" }).click();
try {
    await page.waitForSelector("text=Search past broadcasts", { timeout: 8000 });
} catch {
    console.log("history content selector never appeared");
}
await page.waitForTimeout(1000);
await page.screenshot({ path: "../screenshots/admin/admin-broadcasts-history-live.png", fullPage: true });
console.log("broadcasts history errors:", JSON.stringify(page.errors));
console.log("broadcasts url:", page.url());

await browser.close();
