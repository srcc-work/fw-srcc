// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const ADMIN_URL = "http://localhost:3109";
const CLASS_URL = "http://localhost:3108";

function loadSession(file) {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
  delete s.weak_password;
  return s;
}

test("design review: admin /fees page + modals", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const session = loadSession("admin-session.json");
  await ctx.addCookies([{
    name: "admin-at",
    value: encodeURIComponent(JSON.stringify(session)),
    domain: new URL(ADMIN_URL).hostname,
    path: "/",
    secure: false,
  }]);
  const page = await ctx.newPage();
  await page.goto(`${ADMIN_URL}/fees`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: "../screenshots/local/admin-fees-page.png", fullPage: true });

  const createBtn = page.getByRole("button", { name: /create|new fee|add fee|assign/i }).first();
  if (await createBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
    await createBtn.click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: "../screenshots/local/admin-fees-create-modal.png", fullPage: true });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  } else {
    console.log("No create button found on /fees page");
  }

  // Try opening a detail modal by clicking the first row/card.
  const rowCandidates = page.locator("table tbody tr, [class*='cursor-pointer']").first();
  if (await rowCandidates.isVisible({ timeout: 5000 }).catch(() => false)) {
    await rowCandidates.click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: "../screenshots/local/admin-fees-detail-modal.png", fullPage: true });
  } else {
    console.log("No clickable fee row found");
  }
});

test("design review: class /fees page pre-choice and post-choice", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const session = loadSession("student-fresh-session.json");
  await ctx.addCookies([{
    name: "learn-at",
    value: encodeURIComponent(JSON.stringify(session)),
    domain: new URL(CLASS_URL).hostname,
    path: "/",
    secure: false,
  }]);
  const page = await ctx.newPage();
  await page.goto(`${CLASS_URL}/fees`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: "../screenshots/local/class-fees-page.png", fullPage: true });

  await page.goto(`${CLASS_URL}/batches`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: "../screenshots/local/class-batches-page.png", fullPage: true });
});
