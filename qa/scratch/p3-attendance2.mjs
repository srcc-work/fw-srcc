import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./teacher1-session.json");
const { browser, page } = await newCtx(3107, "host-at", session);

await page.goTo("/attendance", 10000);
await page.waitForTimeout(1500);
let t = await bodyText(page);
console.log("STUDENTS_SNIPPET:", t.slice(t.indexOf("marked)"), t.indexOf("marked)") + 400));

// click Present for first student row, Late for second
const rows = page.locator('div.flex.items-center.justify-between.gap-3.p-3');
const count = await rows.count();
console.log("ROW_COUNT:", count);
for (let i = 0; i < count; i++) {
  const rowText = await rows.nth(i).textContent();
  console.log(i, rowText.slice(0, 60));
}
await browser.close();
