import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/schedule?tab=list", 10000);
const sel = page.locator("select").first();
await sel.selectOption({ label: "Done" });
await page.waitForTimeout(1000);
let t = await bodyText(page);
console.log("DONE_SNIPPET:", t.slice(0, 1200));
await browser.close();
