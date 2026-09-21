import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/attendance", 10000);
await page.waitForTimeout(1000);

const rows = page.locator('div.flex.items-center.justify-between.gap-3.p-3');
await rows.nth(0).getByRole("button", { name: "Present" }).click();
await rows.nth(1).getByRole("button", { name: "Late" }).click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Save Attendance" }).click();
await page.waitForTimeout(4000);

let t = await bodyText(page);
console.log("AFTER_SAVE1:", t.slice(t.indexOf("Attendance rate"), t.indexOf("Attendance rate") + 100));
console.log("URL:", page.url());
await browser.close();
