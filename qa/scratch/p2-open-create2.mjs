import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/batches", 10000);
await page.getByRole("button", { name: "Create Batch" }).click();
await page.waitForTimeout(1500);
const t = await bodyText(page);
const idx = t.indexOf("Batch Name");
console.log("HAS_BATCH_NAME_LABEL:", idx >= 0);
console.log("SNIPPET_AROUND:", idx >=0 ? t.slice(idx-50, idx+500) : "N/A");
console.log("INPUT_COUNT:", await page.locator("input").count());
await browser.close();
