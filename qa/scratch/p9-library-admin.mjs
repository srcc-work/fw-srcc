import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/library");
console.log("BEFORE:", (await bodyText(page)).match(/Titles\d+|Total copies\d+|Available now\d+/g));

await page.getByRole("button", { name: /add book/i }).click();
await page.waitForTimeout(1500);
console.log("MODAL_TEXT:", (await bodyText(page)).slice(0, 400));

// Try to fill common fields by label/placeholder
const fillIfExists = async (locator, value) => {
  try {
    if (await locator.count() > 0) { await locator.first().fill(value); return true; }
  } catch {}
  return false;
};

await fillIfExists(page.getByLabel(/title/i), "QA Test Book: Financial Accounting Basics");
await fillIfExists(page.getByLabel(/author/i), "QA Author");
await fillIfExists(page.getByLabel(/isbn/i), `QA-${Date.now()}`);
await fillIfExists(page.getByLabel(/copies|quantity|total/i), "3");
await fillIfExists(page.getByPlaceholder(/title/i), "QA Test Book: Financial Accounting Basics");
await fillIfExists(page.getByPlaceholder(/author/i), "QA Author");

await page.waitForTimeout(500);
console.log("FORM_LABELS:", JSON.stringify(await page.locator("label").allTextContents()));
console.log("FORM_INPUTS_PLACEHOLDER:", JSON.stringify(await page.locator("input").evaluateAll(els => els.map(e => e.placeholder))));

await page.screenshot({ path: "p9-add-book-modal.png" });
console.log("ERRORS:", page.errors);
await browser.close();
