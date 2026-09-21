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
page.on("console", (msg) => { if (msg.type() === "error") errors.push(`[console] ${msg.text()}`); });
page.on("response", (r) => { if (r.status() >= 500) errors.push(`[http ${r.status()}] ${r.url()}`); });

await page.goto("http://localhost:3109/certificate-templates", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);
await page.screenshot({ path: "cert-01-list.png", fullPage: true });

await page.getByRole("button", { name: "New template" }).first().click();
await page.waitForTimeout(2500);
await page.screenshot({ path: "cert-02-new-empty.png", fullPage: true });

// Upload background
await page.locator('input[type="file"]').setInputFiles("../../frontends/admin/public/illustrations/empty-state-art.jpg");
await page.waitForTimeout(2000);
await page.screenshot({ path: "cert-03-bg-uploaded.png", fullPage: true });

// Fill name
await page.getByPlaceholder("e.g. Course Completion Certificate").fill("QA Test Certificate Template");

// Add a text field, then drag it to a distinct visible spot
await page.getByRole("button", { name: "Add text" }).click();
await page.waitForTimeout(500);

// Add a QR field
await page.getByRole("button", { name: "Add QR code" }).click();
await page.waitForTimeout(800);

await page.screenshot({ path: "cert-04-fields-placed.png", fullPage: true });

// Save
await page.getByRole("button", { name: "Save template" }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: "cert-05-after-save.png", fullPage: true });

console.log("URL after save:", page.url());
console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
