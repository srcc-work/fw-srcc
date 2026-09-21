import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/chat", 10000);
const t = await bodyText(page);
console.log("ERRORS:", page.errors);
console.log("HAS_MESSAGE:", t.includes("QA cross-role chat test"));
const idx = t.indexOf("QA cross-role chat test");
console.log("SNIPPET:", t.slice(idx - 60, idx + 150));
await browser.close();
