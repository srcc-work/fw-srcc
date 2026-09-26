// @ts-check
// Teacher-side payslip cross-check. Run AFTER payroll-admin.spec.js (reads payroll-state.json).
// Needs teach dev server on :3107 (one frontend at a time) and the :3101 gateway.
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const TEACH_URL = "http://localhost:3107";
const SHOTS = path.join(__dirname, "..", "screenshots", "payroll");
const state = JSON.parse(readFileSync(path.join(__dirname, "..", "payroll-state.json"), "utf8"));

const env = Object.fromEntries(
  readFileSync(path.join(__dirname, "..", "..", "..", "services", ".env.local"), "utf8")
    .split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }),
);

async function login(email, password) {
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const s = await r.json();
  if (!r.ok) throw new Error(`login ${email}: ${JSON.stringify(s)}`);
  delete s.weak_password;
  return s;
}

const inr = (n) => `₹${n.toLocaleString("en-IN")}`;

test("teacher sees paid payslip whose math matches the admin run", async ({ browser }) => {
  test.setTimeout(3000000);
  const teacher = await login("teacher2@srcc.example", "QaTest12345!");
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: "host-at", value: encodeURIComponent(JSON.stringify(teacher)), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(`${TEACH_URL}/earnings`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Payslips").first()).toBeVisible({ timeout: 120000 });
  const row = page.getByRole("row", { name: /June 2026/ });
  await expect(row).toBeVisible({ timeout: 120000 });
  await expect(row.getByText("PAID")).toBeVisible();
  await expect(row).toContainText(inr(state.net));
  await page.screenshot({ path: `${SHOTS}/11-teacher-earnings.png`, fullPage: true });

  await row.getByRole("button", { name: "View" }).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg.getByText("Payslip · June 2026")).toBeVisible({ timeout: 120000 });
  await expect(dlg.getByText("QA bonus")).toBeVisible();
  await expect(dlg.getByText("QA deduction")).toBeVisible();
  await expect(dlg.getByText(new RegExp(`${state.classes} × `))).toBeVisible();
  await expect(dlg.getByText("Net pay").locator("..")).toContainText(inr(state.net));
  await expect(dlg.getByText(/ref QA-UTR-0001/)).toBeVisible();
  expect(state.net).toBe(state.earnings + 500 - 200);
  await page.screenshot({ path: `${SHOTS}/12-teacher-payslip.png` });
  expect(errors).toEqual([]);
});
