import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);
page.on("dialog", async d => { console.log("DIALOG:", d.message()); await d.accept(); });

await page.goTo("/take-exam/64cbd7ab-5a74-434c-acb2-20759cc8ff92", 10000);
await page.getByRole("button", { name: "Enter Fullscreen & Begin" }).click();
await page.waitForTimeout(1500);

await page.getByText("Assets = Liabilities + Equity", { exact: true }).click();
await page.waitForTimeout(500);

await page.getByRole("button", { name: "Submit Exam" }).click();
await page.waitForTimeout(1000);
// confirm dialog might appear, or a modal confirm button
try {
  await page.getByRole("button", { name: /Confirm|Yes|Submit/i }).last().click({ timeout: 3000 });
} catch(e) { console.log("NO_CONFIRM_BTN", e.message); }
await page.waitForTimeout(4000);

const t = await bodyText(page);
console.log("SNIPPET:", t.slice(0, 700));
console.log("ERRORS:", page.errors);
await browser.close();
