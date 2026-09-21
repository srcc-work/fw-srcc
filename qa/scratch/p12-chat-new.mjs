import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/chat", 10000);
await page.getByRole("button", { name: "New Chat" }).click();
await page.waitForTimeout(1500);
const t = await bodyText(page);
console.log("MODAL_SNIPPET:", t.slice(0, 900));
await browser.close();
