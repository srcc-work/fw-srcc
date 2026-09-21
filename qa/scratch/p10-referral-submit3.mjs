import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/referral", 10000);
await page.getByRole("button", { name: "Refer a Friend" }).click();
await page.waitForTimeout(800);

const inputs = await page.locator("input").count();
console.log("INPUT_COUNT:", inputs);
await page.locator("input").nth(0).fill("QA Referred Friend");
await page.locator("input").nth(1).fill("qa-referred-friend@example.com");
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Add Referral" }).click();
await page.waitForTimeout(3000);

const t = await bodyText(page);
console.log("HAS_NEW_ROW:", t.includes("QA Referred Friend"));
const idx = t.indexOf("QA Referred Friend");
console.log("ROW:", t.slice(idx - 20, idx + 150));
await browser.close();
