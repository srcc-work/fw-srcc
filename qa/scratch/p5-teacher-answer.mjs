import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher2-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/doubts", 10000);
await page.getByText("QA test doubt: interest rate question").click();
await page.waitForTimeout(1000);
await page.locator("textarea").first().fill("QA answer: interest rate reflects opportunity cost of capital over time.");
await page.locator("select").first().selectOption("ANSWERED");
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Save" }).click();
await page.waitForTimeout(3000);

const t = await bodyText(page);
console.log("ANSWERED_COL_HAS_IT:", t.includes("Answered") );
console.log("ERRORS:", page.errors);
await browser.close();
