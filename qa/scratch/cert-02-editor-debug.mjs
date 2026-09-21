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

await page.goto("http://localhost:3109/certificate-templates/new", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);

await page.locator('input[type="file"]').setInputFiles("../../frontends/admin/public/illustrations/empty-state-art.jpg");
await page.waitForTimeout(2000);

const info = await page.evaluate(() => {
  const c = document.querySelector("canvas");
  if (!c) return null;
  return {
    attrWidth: c.width,
    attrHeight: c.height,
    cssWidth: c.style.width,
    cssHeight: c.style.height,
    clientWidth: c.clientWidth,
    clientHeight: c.clientHeight,
  };
});
console.log("CANVAS INFO:", JSON.stringify(info, null, 2));

await page.screenshot({ path: "cert-editor-bg-only.png", fullPage: true });
console.log("ERRORS:", JSON.stringify(errors));
await browser.close();
