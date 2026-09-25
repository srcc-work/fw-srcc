// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const ADMIN_URL = "http://localhost:3109";
function loadSession(file) {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
  delete s.weak_password;
  return s;
}

test("admin fee detail modal", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const session = loadSession("admin-session.json");
  await ctx.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(session)), domain: new URL(ADMIN_URL).hostname, path: "/", secure: false }]);
  const page = await ctx.newPage();
  await page.goto(`${ADMIN_URL}/fees`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.getByRole("button", { name: /^View$/i }).first().click({ timeout: 8000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "../screenshots/local/admin-fees-detail-modal.png", fullPage: true });
});
