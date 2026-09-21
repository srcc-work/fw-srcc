import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/referral", 10000);
try {
  await page.getByRole("button", { name: /Add Referral/i }).click();
  await page.waitForTimeout(1000);
} catch (e) { console.log("CLICK_ERR", e.message); }

const inputs = await page.locator("input").count();
console.log("INPUT_COUNT:", inputs);
for (let i = 0; i < inputs; i++) {
  const ph = await page.locator("input").nth(i).getAttribute("placeholder");
  console.log(i, ph);
}
await browser.close();
