// @ts-check
const { test } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");
const env = Object.fromEntries(readFileSync(path.join(__dirname, "..", "..", "..", "services", ".env.local"), "utf8").split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const SHOTS = path.join(__dirname, "..", "screenshots", "layout-renewal", "all");
test("exercises mocked", async ({ browser }) => {
  test.setTimeout(300000);
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@srcc.example", password: "QaTest#2026Admin" }) });
  const admin = await r.json(); delete admin.weak_password;
  const mk = (i, b, st, sub) => ({ id: "e" + i, batchId: "b" + b, title: `Unit test ${i}`, description: null, maxScore: 50, questionCount: 20, courseTitle: b === 1 ? "Achiever XI-A" : "Pace XII-A", subject: sub, teacherName: "T. Sharma", startTime: new Date(Date.now() - 864e5 * i).toISOString(), endTime: new Date(Date.now() - 864e5 * i + 36e5).toISOString(), durationMinutes: 60, category: "TEST", status: st, submissionCount: 20 - i, rosterSize: 24, submissionRate: 80, averageScore: 30 + i * 2 });
  for (const [label, vp] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addCookies([{ name: "admin-at", value: encodeURIComponent(JSON.stringify(admin)), domain: "localhost", path: "/" }]);
    const page = await ctx.newPage();
    await page.route(/\/teacher\/exams$/, (route) => route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ success: true, exams: [mk(1, 1, "PUBLISHED", "Accounts"), mk(2, 1, "PUBLISHED", "Economics"), mk(3, 2, "PUBLISHED", "Business Studies"), mk(4, 2, "DRAFT", "Accounts")] }) }));
    await page.goto("http://localhost:3109/exercises", { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForTimeout(30000);
    await page.screenshot({ path: path.join(SHOTS, `exercises-mock-${label}.png`), fullPage: label === "desk" });
    await ctx.close();
  }
});
