import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:3110", { waitUntil: "networkidle" });

await page.click('a[href="#features"]');
await page.waitForTimeout(600);
await page.screenshot({ path: "landing-features.png" });

// FAQ interaction: click second question
await page.click('a[href="#faq"]');
await page.waitForTimeout(600);
const questions = await page.locator('button:has-text("How is the fee billed")').first();
await questions.click();
await page.waitForTimeout(400);
await page.screenshot({ path: "landing-faq-interact.png" });

await browser.close();
