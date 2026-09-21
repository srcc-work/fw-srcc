import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/chat?newId=efbd41ad-b44c-4fbf-865e-a61468e8fb00", 10000);
let t = await bodyText(page);
console.log("AFTER_START:", t.slice(0, 500));

const box = page.locator('textarea, input[type="text"]').last();
await box.fill("QA cross-role chat test: hi Priya, quick question about the next class.");
await page.waitForTimeout(300);
await page.keyboard.press("Enter");
await page.waitForTimeout(3000);

t = await bodyText(page);
console.log("HAS_MESSAGE:", t.includes("QA cross-role chat test"));
console.log("ERRORS:", page.errors);
await browser.close();
