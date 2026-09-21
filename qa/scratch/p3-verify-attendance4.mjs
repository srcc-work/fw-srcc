import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/schedule?tab=list", 10000);
const sel = page.locator("select").first();
await sel.selectOption({ label: "Done" });
await page.waitForTimeout(1000);

// find the Accounts Sep 7 row's Attendance button
const rows = page.locator("text=Accounts - Achiever XI - A (Accounts) - Class 3");
console.log("ROW_COUNT:", await rows.count());

const attnButtons = page.getByRole("button", { name: "Attendance" });
console.log("ATTN_BTN_COUNT:", await attnButtons.count());
// Class 3 (Sep 7 Accounts) should be 3rd Attendance button (index 2) given order shown
await attnButtons.nth(2).click();
await page.waitForTimeout(1500);

const t = await bodyText(page);
console.log("MODAL_SNIPPET:", t.slice(t.indexOf("Excused") - 100, t.indexOf("Excused") + 100));
console.log("HAS_EXCUSED_TEXT:", t.includes("Excused") || t.includes("EXCUSED"));
console.log("SNIPPET_AROUND:", t.slice(0, 100));
await browser.close();
