import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([{ name: "learn-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" }]);
const page = await context.newPage();
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(`[console] ${msg.text()}`); });
page.on("pageerror", (err) => errors.push(`[pageerror] ${String(err)}`));

await page.goto("http://localhost:3108/doubts", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(3000);

await page.locator("select").first().selectOption({ index: 1 });
await page.fill('input[placeholder="What\'s the doubt?"]', "QA test: why does marginal cost curve intersect ATC at its minimum?");
await page.getByRole("button", { name: "Submit Doubt" }).click();
await page.waitForTimeout(2000);
await page.screenshot({ path: "class-doubt-submitted.png" });

console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
