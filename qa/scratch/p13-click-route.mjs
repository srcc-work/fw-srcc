import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/notifications", 8000);
await page.getByText("Your doubt was answered").first().click();
await page.waitForTimeout(2500);
console.log("URL_AFTER_CLICK:", page.url());
await browser.close();
