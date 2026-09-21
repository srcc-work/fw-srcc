import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/batches", 10000);
await page.getByRole("button", { name: /Add Batch|Create Batch|New Batch/i }).click().catch(async e => {
  console.log("BTN_ERR", e.message);
});
await page.waitForTimeout(1500);
const t = await bodyText(page);
console.log("SNIPPET:", t.slice(0, 1500));
await browser.close();
