// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");
const env = Object.fromEntries(readFileSync(path.join(__dirname, "..", "..", "..", "services", ".env.local"), "utf8").split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const SHOTS = path.join(__dirname, "..", "screenshots", "layout-renewal");
async function login(email, password) {
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const s = await r.json(); if (!r.ok) throw new Error(JSON.stringify(s)); delete s.weak_password; return s;
}
async function settle(page){ await page.waitForTimeout(3000); for (let i=0;i<40;i++){ const busy = await page.locator(".animate-spin").count(); if(!busy) break; await page.waitForTimeout(3000);} await page.waitForTimeout(1500);}
test("admin layout renewal shots 2", async ({ browser }) => {
  test.setTimeout(600000);
  const admin = await login("admin@srcc.example", "QaTest#2026Admin");
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  await page.goto("http://localhost:3109/payments", { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector("input[placeholder^=\"Search by student\"]", { timeout: 150000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.join(SHOTS, "payments2.png") });
});
