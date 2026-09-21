import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/library");
await page.getByRole("button", { name: "Circulation" }).click();
await page.waitForTimeout(1500);
const t = await bodyText(page);
const idx = t.indexOf("SRCC Student");
console.log("ROW_SNIPPET:", t.slice(idx - 50, idx + 300));
await browser.close();
