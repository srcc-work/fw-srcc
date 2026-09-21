import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/library");
await page.getByRole("button", { name: "Circulation" }).click();
await page.waitForTimeout(1000);
await page.getByRole("button", { name: "Issue book" }).click();
await page.waitForTimeout(1500);
console.log("MODAL:", (await bodyText(page)).slice(0, 600));
console.log("LABELS:", JSON.stringify(await page.locator("label").allTextContents()));
console.log("SELECTS:", await page.locator("select").count());
console.log("INPUTS_PLACEHOLDER:", JSON.stringify(await page.locator("input").evaluateAll(els => els.map(e => e.placeholder))));
await page.screenshot({ path: "p9-issue-modal.png" });
await browser.close();
