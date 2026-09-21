import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/exercises", 10000);
await page.getByRole("button", { name: "Create Exercise" }).click();
await page.waitForTimeout(1000);

await page.getByPlaceholder("e.g. Optics Fundamentals Test").fill("QA Test Exercise: Accounting Basics");

// select batch
const batchSelect = page.locator("select").first();
const opts = await batchSelect.locator("option").allTextContents();
console.log("BATCH_OPTS:", opts);
await batchSelect.selectOption({ index: 1 });
await page.waitForTimeout(500);

// Add question already exists by default? check questions count
const addBtn = page.getByRole("button", { name: "Add Question" });
await addBtn.click();
await page.waitForTimeout(500);

// fill question text
await page.locator('textarea[placeholder*="Enter the question text"]').first().fill("What is the accounting equation?");

// fill options (4 option inputs within first question block)
const optionInputs = page.locator('input[placeholder^="Option "]');
const optCount = await optionInputs.count();
console.log("OPTION_INPUT_COUNT:", optCount);
await optionInputs.nth(0).fill("Assets = Liabilities + Equity");
await optionInputs.nth(1).fill("Assets = Liabilities - Equity");
await optionInputs.nth(2).fill("Assets = Revenue - Expenses");
await optionInputs.nth(3).fill("Assets = Equity - Liabilities");
await page.waitForTimeout(300);

// mark first option correct by clicking its button (the whole option row button)
await page.getByText("Assets = Liabilities + Equity").click();
await page.waitForTimeout(500);

await page.getByRole("button", { name: "Publish Exercise" }).click();
await page.waitForTimeout(4000);

const t = await bodyText(page);
console.log("HAS_NEW_EXERCISE:", t.includes("QA Test Exercise"));
console.log("ERRORS:", page.errors);
await browser.close();
