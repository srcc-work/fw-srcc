import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/exercises", 10000);
await page.getByRole("button", { name: "Create Exercise" }).click();
await page.waitForTimeout(1000);

await page.getByPlaceholder("e.g. Optics Fundamentals Test").fill("QA Test Exercise: Accounting Basics");

const batchSelect = page.locator("select").first();
await batchSelect.selectOption({ index: 1 });
await page.waitForTimeout(500);

await page.locator('textarea[placeholder*="Enter the question text"]').first().fill("What is the accounting equation?");

const optionInputs = page.locator('input[placeholder^="Option "]');
console.log("OPTION_INPUT_COUNT:", await optionInputs.count());
await optionInputs.nth(0).fill("Assets = Liabilities + Equity");
await optionInputs.nth(1).fill("Assets = Liabilities - Equity");
await optionInputs.nth(2).fill("Assets = Revenue - Expenses");
await optionInputs.nth(3).fill("Assets = Equity - Liabilities");
await page.waitForTimeout(300);

// click the option's parent button near left edge (radio circle area, avoiding the input)
const optionButtons = page.locator('button:has(input[placeholder^="Option "])');
console.log("OPTION_BUTTON_COUNT:", await optionButtons.count());
await optionButtons.nth(0).click({ position: { x: 15, y: 15 } });
await page.waitForTimeout(500);

await page.getByRole("button", { name: "Publish Exercise" }).click();
await page.waitForTimeout(5000);

const t = await bodyText(page);
console.log("HAS_NEW_EXERCISE:", t.includes("QA Test Exercise"));
console.log("ERRORS:", page.errors);
await browser.close();
