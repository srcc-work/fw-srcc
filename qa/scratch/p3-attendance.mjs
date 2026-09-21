import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/attendance", 10000);
let t = await bodyText(page);
console.log("SNIPPET1:", t.slice(0, 500));
await browser.close();
