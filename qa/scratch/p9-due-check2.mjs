import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/library", 10000);
try {
  await page.getByRole("button", { name: /My Books/i }).click();
  await page.waitForTimeout(1500);
} catch (e) { console.log("CLICK_ERR", e.message); }
const t = await bodyText(page);
const idx = t.indexOf("My Books");
console.log("SNIPPET:", t.slice(idx, idx + 600));
await browser.close();
