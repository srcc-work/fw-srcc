import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/library");
await page.getByRole("button", { name: "Circulation" }).click();
await page.waitForTimeout(1000);
await page.getByRole("button", { name: "Issue book" }).click();
await page.waitForTimeout(1500);

const selects = page.locator("select");
console.log("BOOK_OPTIONS:", JSON.stringify(await selects.nth(0).locator("option").allTextContents()));
console.log("STUDENT_OPTIONS (first 30 chars each):", (await selects.nth(1).locator("option").allTextContents()).slice(0, 10));

await selects.nth(0).selectOption({ label: (await selects.nth(0).locator("option").allTextContents()).find(t => t.includes("QA Test Book")) });
const studentOpt = (await selects.nth(1).locator("option").allTextContents()).find(t => /srcc student|student@srcc/i.test(t)) || (await selects.nth(1).locator("option").allTextContents())[1];
console.log("SELECTED_STUDENT_OPT:", studentOpt);
await selects.nth(1).selectOption({ label: studentOpt });

console.log("MODAL_BUTTONS:", JSON.stringify(await page.locator('[role="dialog"] button, .modal button').allTextContents()));
await page.getByRole("button", { name: /^issue( book)?$/i }).last().click();
await page.waitForTimeout(2500);

const after = await bodyText(page);
console.log("AFTER:", after.match(/Currently issued\d+|Overdue\d+/g));
console.log("HAS_QA_STUDENT_ROW:", after.includes("SRCC Student") || after.includes("QA Test Book"));
console.log("ERRORS:", page.errors);
await page.screenshot({ path: "p9-after-issue.png", fullPage: true });
await browser.close();
