import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
page.on("pageerror", (err) => errors.push(String(err)));

await page.goto("http://localhost:3110", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: "landing-top.png" });

await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.35));
await page.waitForTimeout(300);
await page.screenshot({ path: "landing-mid1.png" });

await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.6));
await page.waitForTimeout(300);
await page.screenshot({ path: "landing-mid2.png" });

await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(300);
await page.screenshot({ path: "landing-bottom.png" });

console.log("CONSOLE_ERRORS:", JSON.stringify(errors));
await browser.close();
