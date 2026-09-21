import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/chat", 10000);
let t = await bodyText(page);
console.log("SNIPPET1:", t.slice(0, 600));

try {
  await page.getByText("SRCC Student").first().click();
  await page.waitForTimeout(2000);
} catch(e) { console.log("CLICK_ERR", e.message); }

t = await bodyText(page);
console.log("HAS_MESSAGE:", t.includes("QA cross-role chat test"));
console.log("SNIPPET2:", t.slice(0, 800));
await browser.close();
