import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/doubts", 10000);
const select = page.locator("select").first();
const optCount = await select.locator("option").count();
console.log("OPT_COUNT:", optCount);
for (let i = 0; i < optCount; i++) {
  console.log(i, await select.locator("option").nth(i).textContent());
}
await select.selectOption({ index: 1 });
await page.locator('input[placeholder="What\'s the doubt?"]').fill("QA test doubt: how does compound interest work?");
await page.locator('textarea').first().fill("QA cross-role pipeline test description.");
await page.setInputFiles('input[type="file"]', "./qa-doubt-attachment.txt");
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Submit Doubt" }).click();
await page.waitForTimeout(8000);

const t = await bodyText(page);
console.log("HAS_NEW_DOUBT:", t.includes("compound interest"));
const idx = t.indexOf("compound interest");
console.log("SNIPPET:", t.slice(idx - 30, idx + 200));
console.log("ERRORS:", page.errors);
await browser.close();
