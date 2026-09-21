import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("teacher-session.json", "utf-8"));
const SCORE = "87";
const FEEDBACK = "QA graded feedback " + Date.now();

const browser = await chromium.launch();
const context = await browser.newContext();
await context.addCookies([
    { name: "host-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
]);
const page = await context.newPage();

await page.goto("http://localhost:3107/exercises", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);

console.log("page loaded:", page.url());

await page.getByRole("button", { name: "Assignments", exact: true }).click();
await page.waitForTimeout(2000);

const bodyAfterTab = await page.textContent("body");
console.log("Assignments tab shows QA Test Assignment:", bodyAfterTab.includes("QA Test Assignment"));

await page.getByText(/QA Test Assignment/i).first().click();
await page.waitForTimeout(2500);

const modalBody = await page.textContent("body");
console.log("grading modal shows submitted student:", modalBody.includes("qa-submission.pdf") || /score|feedback/i.test(modalBody));

const scoreInput = page.getByPlaceholder("0-100").first();
await scoreInput.fill(SCORE);
const feedbackInput = page.getByPlaceholder("Comments for the student").first();
await feedbackInput.fill(FEEDBACK);

await page.getByRole("button", { name: /Save grade|Update/i }).first().click();
await page.waitForTimeout(3000);

const afterSave = await page.textContent("body");
console.log("shows Graded status after save:", /Graded/i.test(afterSave) && afterSave.includes(SCORE));

await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
await page.getByRole("button", { name: "Assignments", exact: true }).click();
await page.waitForTimeout(2000);
await page.getByText(/QA Test Assignment/i).first().click();
await page.waitForTimeout(2500);
const afterReload = await page.textContent("body");
console.log("grade persists after reload:", afterReload.includes(SCORE) && /Graded/i.test(afterReload));

await page.screenshot({ path: "teach-grading.png", fullPage: true });
await browser.close();
console.log("done");
