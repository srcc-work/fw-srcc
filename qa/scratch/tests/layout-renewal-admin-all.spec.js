// @ts-check
const { test } = require("@playwright/test");
const { readFileSync, mkdirSync } = require("fs");
const path = require("path");
const env = Object.fromEntries(readFileSync(path.join(__dirname, "..", "..", "..", "services", ".env.local"), "utf8").split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const SHOTS = path.join(__dirname, "..", "screenshots", "layout-renewal", "all");
mkdirSync(SHOTS, { recursive: true });
async function login(email, password) {
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const s = await r.json(); if (!r.ok) throw new Error(JSON.stringify(s)); delete s.weak_password; return s;
}
async function settle(page) {
  await page.waitForTimeout(2500);
  for (let i = 0; i < 20; i++) { if (!(await page.locator(".animate-spin, .animate-pulse").count())) break; await page.waitForTimeout(2500); }
  await page.waitForTimeout(1200);
}
const PAGES = ["dashboard", "cohorts", "courses", "certificates", "library", "referral", "reports", "career-applications", "teachers", "exercises", "site-content", "payroll", "promo-codes", "profile", "platform-status", "email-settings", "notifications", "broadcasts", "audit-logs", "recordings", "course-plans", "payments"];

for (const [label, vp] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
  test(`admin all pages ${label}`, async ({ browser }) => {
    test.setTimeout(1500000);
    const admin = await login("admin@srcc.example", "QaTest#2026Admin");
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
    const page = await ctx.newPage();
    for (const p of PAGES) {
      try {
        await page.goto(`http://localhost:3109/${p}`, { waitUntil: "domcontentloaded", timeout: 120000 });
        await settle(page);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        console.log(`${label} ${p} overflowX=${overflow}`);
        await page.screenshot({ path: path.join(SHOTS, `${p}-${label}.png`), fullPage: label === "desk" });
      } catch (e) { console.log(`${label} ${p} FAILED ${String(e).slice(0, 120)}`); }
    }
  });
}
