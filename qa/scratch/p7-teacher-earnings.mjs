import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/earnings", 10000);
let t = await bodyText(page);
console.log("ERRORS:", page.errors);
console.log("HAS_12500:", t.includes("12,500") || t.includes("12500"));
console.log("SNIPPET:", t.slice(0, 1000));
await browser.close();
