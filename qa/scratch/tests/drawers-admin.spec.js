// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");
const env = Object.fromEntries(readFileSync(path.join(__dirname, "..", "..", "..", "services", ".env.local"), "utf8").split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const SHOTS = path.join(__dirname, "..", "screenshots", "layout-renewal", "all");
test("form drawers", async ({ browser }) => {
  test.setTimeout(600000);
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@srcc.example", password: "QaTest#2026Admin" }) });
  const admin = await r.json(); delete admin.weak_password;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  const go = async (u, sel) => { await page.goto("http://localhost:3109/" + u, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector(sel, { timeout: 120000 }); await page.waitForTimeout(6000); };
  await go("cohorts", "text=Achiever XI");
  await page.getByRole("button", { name: "Add Cohort" }).first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(SHOTS, "drawer-cohort.png") });
  await page.keyboard.press("Escape");
  await go("batches", "text=Batches");
  const btn = page.getByRole("button", { name: /Create Batch|New Batch|Add Batch/ }).first();
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(1500); await page.screenshot({ path: path.join(SHOTS, "drawer-batch.png") }); }
  await page.keyboard.press("Escape");
  await go("library", "text=Add book");
  await page.getByRole("button", { name: "Add book" }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(SHOTS, "drawer-book.png") });
  const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await m.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
  const pp = await m.newPage();
  await pp.goto("http://localhost:3109/cohorts", { waitUntil: "domcontentloaded", timeout: 120000 });
  await pp.waitForSelector("text=Achiever XI", { timeout: 120000 }); await pp.waitForTimeout(4000);
  await pp.getByRole("button", { name: "Add Cohort" }).first().click(); await pp.waitForTimeout(1200);
  await pp.screenshot({ path: path.join(SHOTS, "drawer-cohort-phone.png") });
});
