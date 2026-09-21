import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/doubts", 10000);
const t = await bodyText(page);
console.log("ERRORS:", page.errors);
const idx = t.indexOf("interest rate question");
console.log("HAS_QUESTION:", idx >= 0);
console.log("SNIPPET:", t.slice(idx - 20, idx + 350));
await browser.close();
