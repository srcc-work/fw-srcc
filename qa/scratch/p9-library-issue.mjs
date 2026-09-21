import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/library");
console.log("ROW_TEXT:", (await bodyText(page)).slice(0, 1200));
console.log("BUTTONS:", JSON.stringify(await page.locator("button").allTextContents()));
await page.screenshot({ path: "p9-catalog.png", fullPage: true });
await browser.close();
