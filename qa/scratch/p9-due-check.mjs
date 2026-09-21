import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/library", 10000);
const t = await bodyText(page);
const idx = t.indexOf("Financial Accounting Basics");
console.log("SNIPPET:", t.slice(idx, idx + 400));
await browser.close();
