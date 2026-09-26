// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");
const env = Object.fromEntries(readFileSync(path.join(__dirname, "..", "..", "..", "services", ".env.local"), "utf8").split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const SHOTS = path.join(__dirname, "..", "screenshots", "color-audit");
async function login(email, password) {
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const s = await r.json(); if (!r.ok) throw new Error(JSON.stringify(s)); delete s.weak_password; return s;
}
test("admin color audit shots", async ({ browser }) => {
  test.setTimeout(240000);
  const admin = await login("admin@srcc.example", "QaTest#2026Admin");
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  for (const [n, u] of [["dashboard", "/dashboard"], ["payments", "/payments"]]) {
    await page.goto("http://localhost:3109" + u, { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForTimeout(30000);
    await page.screenshot({ path: path.join(SHOTS, `admin-${n}.png`) });
  }
});
