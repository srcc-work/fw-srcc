// @ts-check
// Landing: FAQ created via admin API renders in FAQSection, disappears after delete; certificate verify page.
// Needs landing dev server :3110 and gateway :3101 (landing SSR reads NEXT_PUBLIC_API_BASE_URL - check .env.local port).
const { test, expect } = require("@playwright/test");
const { SHOTS, login, api, readState, CREDS } = require("./small-items-lib");

const LANDING = "http://localhost:3110";

test("landing renders admin FAQ and verify page", async ({ page }) => {
  test.setTimeout(900000);
  const admin = await login(...CREDS.admin);
  const q = `QA landing FAQ ${Date.now()}`;
  const created = await api("POST", "/admin/site-content/faqs", admin.access_token, { question: q, answer: "Landing QA answer", sortOrder: 0, isVisible: true });
  expect(created.json?.success, JSON.stringify(created)).toBe(true);
  const id = created.json.item?.id || created.json.id;
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.goto(`${LANDING}/#faq`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText(q)).toBeVisible({ timeout: 240000 });
    await page.getByText(q).click();
    await expect(page.getByText("Landing QA answer")).toBeVisible();
    await page.locator("#faq").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/faq-landing-1.png`, fullPage: false });
  } finally {
    if (id) await api("DELETE", `/admin/site-content/faqs/${id}`, admin.access_token);
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(8000);
  await expect(page.getByText(q)).toHaveCount(0);

  const st = readState();
  if (st.certCode) {
    await page.goto(`${LANDING}/verify/${st.certCode}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText(st.certTitle)).toBeVisible({ timeout: 240000 });
    await page.screenshot({ path: `${SHOTS}/cert-verify-valid.png` });
    await page.goto(`${LANDING}/verify/NOTACODE12345`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);
    await page.screenshot({ path: `${SHOTS}/cert-verify-invalid.png` });
    await expect(page.getByText(st.certTitle)).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
