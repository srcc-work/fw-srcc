// @ts-check
// Payroll admin flow. Prereq: `bun run scripts/qaPayrollSeed.ts seed` (services/),
// local scheduling-service via the :3101 gateway, admin dev server on :3109.
// Run with node: npx playwright test payroll-admin.spec.js (from qa/scratch).
const { test, expect } = require("@playwright/test");
const { readFileSync, writeFileSync } = require("fs");
const path = require("path");

const ADMIN_URL = "http://localhost:3109";
const API = "http://localhost:3101";
const SHOTS = path.join(__dirname, "..", "screenshots", "payroll");
const STATE = path.join(__dirname, "..", "payroll-state.json");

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

test.describe.configure({ mode: "serial" });

test("admin generates, edits, finalizes and pays a payroll run", async ({ browser, request }) => {
  test.setTimeout(3000000);
  const admin = await login("admin@srcc.example", "QaTest#2026Admin");
  const teacher2 = await login("teacher2@srcc.example", "QaTest12345!");

  // Payout details are a prerequisite for paying; done via API (the teacher UI form is exercised in the teacher spec).
  const pd = await request.post(`${API}/teacher/payout-details`, {
    headers: { Authorization: `Bearer ${teacher2.access_token}` },
    data: { method: "vpa", accountHolderName: "Rahul Verma", accountNumber: "", ifsc: "", vpa: "rahul@okaxis", email: "teacher2@srcc.example", contact: "9876543210" },
  });
  expect((await pd.json()).success !== false).toBeTruthy();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`[${r.status()}] ${r.url()}`); });
  page.on("dialog", (d) => d.accept());
  page.on("response", async (r) => { if (r.url().includes("/admin/payroll") && r.request().method() !== "GET") console.log("API", r.request().method(), r.status(), r.url().replace(API, ""), r.request().postData() || "", await r.text().catch(() => "").then((t) => t.slice(0, 120))); });
  const toast = (re) => page.getByText(re).first();

  await page.goto(`${ADMIN_URL}/payroll`, { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Generate run" })).toBeVisible({ timeout: 60000 });
  await page.screenshot({ path: `${SHOTS}/01-runs-empty.png`, fullPage: true });

  // Pay profiles tab: seeded SALARIED teacher1 + default-rate card.
  await page.getByRole("button", { name: /Pay profiles/ }).click();
  await expect(page.getByText("Priya Sharma")).toBeVisible({ timeout: 90000 });
  await expect(page.getByText("Default rate per completed class")).toBeVisible();
  await expect(page.getByText("Fixed salary").first()).toBeVisible();
  await expect(page.getByText("₹20,000").first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/02-profiles.png`, fullPage: true });

  // Generate a June 2026 run.
  await page.getByRole("button", { name: /Payroll runs/ }).click();
  await page.getByRole("button", { name: "Generate run" }).click();
  await page.getByRole("button", { name: /Month/ }).click();
  await page.getByRole("option", { name: /June 2026/ }).click();
  await page.screenshot({ path: `${SHOTS}/03-generate-modal.png` });
  await page.getByRole("button", { name: "Generate draft" }).click();
  await expect(page.getByRole("heading", { name: "June 2026" })).toBeVisible({ timeout: 90000 });
  await expect(page.getByText("Rahul Verma")).toBeVisible();
  await expect(page.getByText("Priya Sharma")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/04-run-draft.png`, fullPage: true });

  // Rahul (per class, 3 seeded classes): add bonus + deduction, check net math.
  await page.getByRole("row", { name: /Rahul Verma/ }).getByRole("button", { name: "Edit" }).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg.getByText("Earnings", { exact: true }).first()).toBeVisible();
  await expect(dlg.getByText(/3 × /)).toBeVisible();
  await dlg.getByRole("button", { name: "Add line" }).click();
  await dlg.getByLabel("Amount (₹)").fill("500");
  await dlg.getByLabel("Label").fill("QA bonus");
  await dlg.getByRole("button", { name: "Add line" }).last().click();
  await expect(dlg.getByText("QA bonus")).toBeVisible({ timeout: 90000 });
  await dlg.getByRole("button", { name: "Add line" }).click();
  await dlg.getByRole("button", { name: /Type/ }).click();
  await page.getByRole("option", { name: "Deduction" }).click();
  await dlg.getByLabel("Amount (₹)").fill("200");
  await dlg.getByLabel("Label").fill("QA deduction");
  await dlg.getByRole("button", { name: "Add line" }).last().click();
  await expect(dlg.getByText("QA deduction")).toBeVisible({ timeout: 90000 });
  await page.screenshot({ path: `${SHOTS}/05-payslip-draft-lines.png` });

  // Validation: empty label / zero amount rejected locally.
  await dlg.getByRole("button", { name: "Add line" }).click();
  await dlg.getByRole("button", { name: "Add line" }).last().click();
  await expect(dlg.getByText("Give this line a label.")).toBeVisible();
  await expect(dlg.getByText("Enter an amount above ₹0.")).toBeVisible();
  await dlg.getByRole("button", { name: "Cancel" }).click();
  await dlg.getByRole("button", { name: "Close" }).click();

  // Priya (salaried): a deduction larger than salary blocks finalize.
  await page.getByRole("row", { name: /Priya Sharma/ }).getByRole("button", { name: "Edit" }).click();
  await expect(dlg.getByText("Fixed monthly salary")).toBeVisible();
  await dlg.getByRole("button", { name: "Add line" }).click();
  await dlg.getByRole("button", { name: /Type/ }).click();
  await page.getByRole("option", { name: "Deduction" }).click();
  await dlg.getByLabel("Amount (₹)").fill("25000");
  await dlg.getByLabel("Label").fill("QA too big");
  await dlg.getByRole("button", { name: "Add line" }).last().click();
  await expect(dlg.getByText("Net pay must be above ₹0")).toBeVisible({ timeout: 90000 });
  await dlg.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Finalize run" }).click();
  await expect(toast(/Net pay must be above/)).toBeVisible({ timeout: 90000 });
  await page.screenshot({ path: `${SHOTS}/06-finalize-blocked.png` });

  // Remove the bad line, finalize.
  await page.getByRole("row", { name: /Priya Sharma/ }).getByRole("button", { name: "Edit" }).click();
  await dlg.getByRole("button", { name: "Remove" }).first().click();
  await expect(dlg.getByText("QA too big")).toHaveCount(0, { timeout: 90000 });
  await dlg.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Finalize run" }).click();
  await expect(page.getByText("FINALIZED").first()).toBeVisible({ timeout: 90000 });
  await expect(page.getByRole("button", { name: "Finalize run" })).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/07-run-finalized.png`, fullPage: true });

  // Pay Rahul: needs proof + txn id.
  await page.getByRole("row", { name: /Rahul Verma/ }).getByRole("button", { name: "Pay" }).click();
  await expect(dlg.getByText("Mark as paid")).toBeVisible();
  await expect(dlg.getByText("rahul@okaxis")).toBeVisible({ timeout: 90000 });
  await dlg.getByRole("button", { name: "Mark paid" }).click();
  await expect(toast(/Upload the transfer proof first/)).toBeVisible();
  await dlg.locator('input[type="file"]').setInputFiles({
    name: "proof.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64"),
  });
  await expect(dlg.getByText("proof.png")).toBeVisible({ timeout: 90000 });
  await dlg.getByRole("button", { name: "Mark paid" }).click();
  await expect(toast(/Enter the bank\/UPI transaction id/)).toBeVisible();
  await dlg.getByLabel("Bank/UPI transaction id").fill("QA-UTR-0001");
  await page.screenshot({ path: `${SHOTS}/08-pay-form.png` });
  await dlg.getByRole("button", { name: "Mark paid" }).click();
  await expect(dlg.getByText(/ref QA-UTR-0001/)).toBeVisible({ timeout: 90000 });
  await page.screenshot({ path: `${SHOTS}/09-paid.png` });
  await dlg.getByRole("button", { name: "Close" }).click();

  // Legacy tab still loads.
  await page.getByRole("button", { name: /Legacy requests/ }).click();
  await expect(page.getByText(/Older per-batch payment requests/)).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/10-legacy.png`, fullPage: true });

  // Record the API's numbers for the teacher-side cross-check.
  const runs = await (await request.get(`${API}/admin/payroll/runs`, { headers: { Authorization: `Bearer ${admin.access_token}` } })).json();
  const run = runs.runs.find((r) => r.period === "2026-06");
  const detail = await (await request.get(`${API}/admin/payroll/runs/${run.id}`, { headers: { Authorization: `Bearer ${admin.access_token}` } })).json();
  const rahul = detail.payslips.find((p) => p.teacherEmail === "teacher2@srcc.example");
  const priya = detail.payslips.find((p) => p.teacherEmail === "teacher1@srcc.example");
  expect(rahul.status).toBe("PAID");
  expect(rahul.netAmount).toBe(rahul.earningsAmount + 500 - 200);
  expect(priya.status).toBe("FINALIZED");
  expect(priya.netAmount).toBe(20000);
  writeFileSync(STATE, JSON.stringify({ payslipId: rahul.id, net: rahul.netAmount, earnings: rahul.earningsAmount, classes: rahul.classesCompleted }));
  console.log("run totals:", JSON.stringify({ rahul: rahul.netAmount, priya: priya.netAmount, runTotal: runs.runs.find((r) => r.id === run.id).totalNet }));
  expect(runs.runs.find((r) => r.id === run.id).totalNet).toBe(rahul.netAmount + priya.netAmount);
  console.log("page errors:", JSON.stringify(errors));
  expect(errors).toEqual([]);
});
