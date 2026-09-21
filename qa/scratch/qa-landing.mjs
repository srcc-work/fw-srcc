import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(`[console] ${msg.text()}`); });
page.on("pageerror", (err) => errors.push(`[pageerror] ${String(err)}`));

async function shot(url, name, opts = {}) {
    await page.goto(`http://localhost:3110${url}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(opts.wait ?? 1200);
    await page.screenshot({ path: `landing2-${name}.png`, fullPage: opts.fullPage ?? false });
}

await shot("/", "home-top");
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.3));
await page.waitForTimeout(300);
await shot("/", "home-stats", { wait: 300 });

await shot("/register", "register-step1");

// Fill step 1 and submit to progress the wizard for real
const email = `qa-test-${Date.now()}@example.com`;
await page.fill('input[placeholder="Anjali Mehra"]', "QA Test Student");
await page.fill('input[placeholder="anjali@example.com"]', email);
await page.getByRole("button", { name: "Class XI", exact: true }).click();
await page.getByRole("button", { name: /Continue|Registering/ }).click();
await page.waitForTimeout(1500);
await shot("/register", "register-step2-counselling", { wait: 500 });

await shot("/about", "about");
await shot("/team", "team");
await shot("/contact", "contact");
await shot("/apply-to-teach", "apply-to-teach");

console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
