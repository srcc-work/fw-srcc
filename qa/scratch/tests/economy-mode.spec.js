// @ts-check
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

function loadSession() {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", "admin-session.json"), "utf8"));
  delete s.weak_password;
  return s;
}

const BASE_URL = "https://admin-srcclms.vercel.app";

test.beforeEach(async ({ context }) => {
  const session = loadSession();
  await context.addCookies([
    {
      name: "admin-at",
      value: encodeURIComponent(JSON.stringify(session)),
      domain: new URL(BASE_URL).hostname,
      path: "/",
      secure: true,
    },
  ]);
});

test("Create Cohort modal exposes the Economy recording-mode option", async ({ page }) => {
  await page.goto(`${BASE_URL}/cohorts`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);

  const createBtn = page.getByRole("button", { name: /create cohort|add cohort|new cohort/i });
  await expect(createBtn.first()).toBeVisible({ timeout: 15000 });
  await createBtn.first().click();

  await expect(page.getByText(/recording mode/i)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/economy \(screenshare only\)/i)).toBeVisible();
});
