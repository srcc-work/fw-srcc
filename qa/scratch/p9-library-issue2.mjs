import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/library");
await page.getByText("QA Test Book").click();
await page.waitForTimeout(2000);
console.log("AFTER_ROW_CLICK:", (await bodyText(page)).slice(0, 800));
console.log("BUTTONS:", JSON.stringify(await page.locator("button").allTextContents()));
await page.screenshot({ path: "p9-row-click.png", fullPage: true });
await browser.close();
