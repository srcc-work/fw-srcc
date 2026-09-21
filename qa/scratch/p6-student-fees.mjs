import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/fees", 10000);
const t = await bodyText(page);
console.log("ERRORS:", page.errors);
console.log("SNIPPET:", t.slice(0, 900));
await browser.close();
