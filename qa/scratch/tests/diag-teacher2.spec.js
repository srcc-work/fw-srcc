// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const TEACH_URL = "http://localhost:3107";
const ECON_CLASS_ID = "84e46d0e-7ce1-4d40-ad9d-9866b0b753d9";

function loadSession(file) {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
  delete s.weak_password;
  return s;
}

test("diag2: teacher clicks Join Class", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const session = loadSession("teacher2-fresh-session.json");
  await ctx.addCookies([{
    name: "host-at",
    value: encodeURIComponent(JSON.stringify(session)),
    domain: new URL(TEACH_URL).hostname,
    path: "/",
    secure: false,
  }]);
  const page = await ctx.newPage();
  await page.goto(`${TEACH_URL}/classroom/${ECON_CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.getByRole("button", { name: /^Join Class$/i }).click();
  await page.waitForTimeout(8000);
  await page.screenshot({ path: "diag-screenshots/teacher-joined.png", fullPage: true });
  console.log("video count", await page.locator("video").count());
});
