import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./newstudent-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/", 12000);
let t = await bodyText(page);
console.log("HOME_ERRORS:", page.errors);
console.log("HOME_SNIPPET:", t.slice(0, 400));

await page.goTo("/batches", 10000);
t = await bodyText(page);
console.log("BATCHES_ERRORS:", page.errors);
console.log("HAS_ACCOUNTS:", t.includes("Accounts"));
console.log("BATCHES_SNIPPET:", t.slice(0, 600));
await browser.close();
