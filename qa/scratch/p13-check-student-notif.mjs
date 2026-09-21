import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/", 8000);
try {
  await page.getByRole("button", { name: /notification/i }).click();
} catch(e) {
  // try bell icon by aria-label fallback
  await page.locator('[aria-label*="otification" i]').first().click().catch(()=>{});
}
await page.waitForTimeout(1500);
let t = await bodyText(page);
console.log("BELL_SNIPPET:", t.slice(0, 600));

await page.goTo("/notifications", 8000);
t = await bodyText(page);
const idx = t.indexOf("doubt");
console.log("NOTIF_PAGE_HAS_DOUBT:", idx >= 0 || t.toLowerCase().includes("doubt"));
console.log("NOTIF_SNIPPET:", t.slice(0, 800));
await browser.close();
