import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/exercises", 10000);
await page.getByText("QA Test Exercise: Accounting Basics").locator("xpath=ancestor::div[3]").getByRole("button", { name: "Take Exam" }).click().catch(async () => {
  // fallback: click the first "Take Exam" near the QA exercise card by text proximity
  const cards = page.locator("text=QA Test Exercise: Accounting Basics");
  await cards.first().click();
});
await page.waitForTimeout(2000);
console.log("URL:", page.url());
const t = await bodyText(page);
console.log("SNIPPET:", t.slice(0, 500));
await browser.close();
