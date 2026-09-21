import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/library");
await page.getByRole("button", { name: "Circulation" }).click();
await page.waitForTimeout(1500);
console.log("CIRC_TEXT:", (await bodyText(page)).slice(0, 900));
console.log("BUTTONS:", JSON.stringify(await page.locator("button").allTextContents()));
await page.screenshot({ path: "p9-circulation.png", fullPage: true });
await browser.close();
