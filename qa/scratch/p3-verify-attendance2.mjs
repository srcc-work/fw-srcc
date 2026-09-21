import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/schedule?tab=list", 10000);
let t = await bodyText(page);
console.log("SNIPPET:", t.slice(0, 900));
await browser.close();
