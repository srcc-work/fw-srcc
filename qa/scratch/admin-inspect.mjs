import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./admin-session.json", "utf8"));
delete session.weak_password;

const url = process.argv[2];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([
  { name: "admin-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
]);
const page = await context.newPage();
await page.goto(`http://localhost:3109${url}`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(4000);
console.log("BUTTONS:", JSON.stringify(await page.locator("button").allTextContents()));
console.log("LINKS:", JSON.stringify(await page.locator("a").allTextContents()));
console.log("HEADINGS:", JSON.stringify(await page.locator("h1,h2,h3").allTextContents()));
await browser.close();
