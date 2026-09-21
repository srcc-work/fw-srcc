import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/batches", 10000);
await page.getByRole("button", { name: "Create Batch" }).click();
await page.waitForTimeout(1500);
const t = await bodyText(page);
console.log("SNIPPET:", t.slice(0, 2000));
await browser.close();
