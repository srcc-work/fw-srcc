// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const CLASS_URL = "http://localhost:3108";
const CLASS_ID = "84e46d0e-7ce1-4d40-ad9d-9866b0b753d9";

function loadSession(file) {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
  delete s.weak_password;
  return s;
}

test("diag recording - open People tab and pin teacher screen", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const session = loadSession("student-fresh-session.json");
  await ctx.addCookies([{ name: "learn-at", value: encodeURIComponent(JSON.stringify(session)), domain: new URL(CLASS_URL).hostname, path: "/", secure: false }]);
  const page = await ctx.newPage();
  await page.goto(`${CLASS_URL}/recordings/${CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.locator("text=People").first().click({ timeout: 5000 }).catch(e => console.log("people click failed", e.message));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "diag-screenshots/recording-people-tab.png", fullPage: true });
  const html = await page.locator("body").innerHTML();
  require("fs").writeFileSync("diag-screenshots/recording-people.html", html);
});
