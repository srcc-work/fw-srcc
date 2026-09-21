import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./admin-session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
await context.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" }]);
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`[pageerror] ${e}`));
page.on("response", (r) => { if (r.status() >= 500) errors.push(`[http ${r.status()}] ${r.url()}`); });

await page.goto("http://localhost:3109/certificates", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.screenshot({ path: "cert-06-cert-list.png", fullPage: true });

await page.getByRole("button", { name: "Issue certificate" }).first().click();
await page.waitForTimeout(1200);

const dialog = page.getByRole("dialog");
await dialog.screenshot({ path: "cert-07-issue-modal-empty.png" });

const selects = dialog.locator("select");
console.log("select count:", await selects.count());

// order: Student, Batch, Template
const studentSelect = selects.nth(0);
const optionValues = await studentSelect.locator("option").allTextContents();
console.log("student options:", optionValues);
await studentSelect.selectOption({ index: 1 });

await dialog.getByPlaceholder(/Certificate of Completion/i).fill("QA Test Certificate - End to End");

const templateSelect = selects.nth(2);
const templateOptTexts = await templateSelect.locator("option").allTextContents();
console.log("template options:", templateOptTexts);
await templateSelect.selectOption({ label: "QA Test Certificate Template" });

await dialog.screenshot({ path: "cert-08-issue-modal-filled.png" });

await dialog.getByRole("button", { name: "Issue certificate" }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: "cert-09-after-issue.png", fullPage: true });

console.log("URL after issue:", page.url());
console.log("ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
