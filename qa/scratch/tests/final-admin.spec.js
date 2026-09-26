// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");
const env = Object.fromEntries(readFileSync(path.join(__dirname, "..", "..", "..", "services", ".env.local"), "utf8").split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const SHOTS = path.join(__dirname, "..", "screenshots", "layout-renewal", "all");
test("final", async ({ browser }) => {
  test.setTimeout(600000);
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@srcc.example", password: "QaTest#2026Admin" }) });
  const admin = await r.json(); delete admin.weak_password;
  const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await m.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
  const pp = await m.newPage();
  await pp.goto("http://localhost:3109/cohorts", { waitUntil: "domcontentloaded", timeout: 120000 });
  await pp.waitForSelector("text=Achiever XI", { timeout: 120000 }); await pp.waitForTimeout(4000);
  await pp.getByRole("button", { name: "Add Cohort" }).first().click(); await pp.waitForTimeout(1200);
  await pp.screenshot({ path: path.join(SHOTS, "drawer-cohort-phone.png") });
  const d = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await d.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
  const p = await d.newPage();
  await p.goto("http://localhost:3109/payments", { waitUntil: "domcontentloaded", timeout: 120000 });
  await p.waitForSelector("input[placeholder^=\"Search by student\"]", { timeout: 150000 });
  await p.waitForTimeout(12000);
  await p.screenshot({ path: path.join(SHOTS, "payments-final.png") });
  await p.goto("http://localhost:3109/courses", { waitUntil: "domcontentloaded", timeout: 120000 });
  await p.waitForSelector("text=No courses found", { timeout: 120000 });
  await p.screenshot({ path: path.join(SHOTS, "courses-final.png") });
});
