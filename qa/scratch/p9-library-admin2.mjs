import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/library");
await page.getByRole("button", { name: /add book/i }).click();
await page.waitForTimeout(1000);

await page.getByPlaceholder("Book title").fill("QA Test Book: Financial Accounting Basics");
await page.getByPlaceholder("Author name").fill("QA Author");
await page.getByPlaceholder("Optional").fill(`QA-${Date.now()}`);
const numInput = page.locator('input[type="number"]');
await numInput.first().fill("3");

console.log("MODAL_BUTTONS:", JSON.stringify(await page.locator('[role="dialog"] button, .modal button').allTextContents()));
await page.getByRole("button", { name: /^(add book|save|create|submit)$/i }).last().click();
await page.waitForTimeout(2500);

const after = await bodyText(page);
console.log("AFTER:", after.match(/Titles\d+|Total copies\d+|Available now\d+/g));
console.log("HAS_QA_BOOK:", after.includes("QA Test Book"));
console.log("ERRORS:", page.errors);
await page.screenshot({ path: "p9-after-add.png" });
await browser.close();
