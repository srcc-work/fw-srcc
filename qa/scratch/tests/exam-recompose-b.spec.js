// @ts-check
// Fork B QA: class exam taker (briefing, in-progress, review), notifications, error state, loading screen. Mocked APIs.
const { test } = require("@playwright/test");
const { readFileSync, mkdirSync } = require("fs");
const path = require("path");
const env = Object.fromEntries(readFileSync(path.join(__dirname, "..", "..", "..", "services", ".env.local"), "utf8").split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const SHOTS = path.join(__dirname, "..", "screenshots", "recompose-b");
mkdirSync(SHOTS, { recursive: true });
const BASE = "http://localhost:3108";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const json = (body) => ({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });

const questions = Array.from({ length: 14 }, (_, i) => ({
  qId: i + 1,
  text: i === 3 ? "Explain in your own words how the accounting equation changes when a business purchases equipment on credit." : `Which of the following best describes the going concern concept (question ${i + 1})?`,
  options: i === 3 ? [] : ["The business will continue operating in the foreseeable future", "The business will be liquidated next year", "Assets are recorded at market value only", "Liabilities are ignored until due"],
  correctAnswer: i === 3 ? null : "The business will continue operating in the foreseeable future",
  imageUrl: null,
}));
const examBase = { id: "e1", title: "Accounts Unit Test 3", subject: "Accounts", category: "TEST", courseTitle: "Achiever XI-A", description: "Attempt all questions. No negative marking.", durationMinutes: 45, maxScore: 50, questions };

async function session() {
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email: "student@srcc.example", password: "QaTest#2026Student" }) });
  const s = await r.json(); delete s.weak_password; return s;
}

for (const [label, vp] of [["desk", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
  test(`exam taker ${label}`, async ({ browser }) => {
    test.setTimeout(300000);
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addCookies([{ name: "learn-at", value: encodeURIComponent(JSON.stringify(await session())), domain: "localhost", path: "/" }]);
    const page = await ctx.newPage();
    await page.route(/\/student\/exams\/e1\/start$/, (r) => r.fulfill(json({ success: true, submission: { status: "IN_PROGRESS", startedAt: Date.now(), expiresAt: Date.now() + 40 * 60000, strikes: 1 } })));
    await page.route(/\/student\/exams\/e1\/progress$/, (r) => r.fulfill(json({ success: true })));
    await page.route(/\/exams\/e1$/, (r) => r.fulfill(json({ success: true, exam: { ...examBase, questions: questions.map(({ correctAnswer, ...q }) => q), submission: { status: "IN_PROGRESS", startedAt: Date.now(), expiresAt: Date.now() + 40 * 60000, strikes: 1 } } })));
    await page.goto(`${BASE}/take-exam/e1`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.getByText("Before you begin").waitFor({ timeout: 120000 });
    await page.screenshot({ path: path.join(SHOTS, `exam-briefing-${label}.png`) });
    await page.getByRole("button", { name: /Enter fullscreen/ }).click();
    await page.getByText("Question 1 of 14").waitFor({ timeout: 30000 });
    await page.getByRole("radio").first().click();
    await page.getByRole("button", { name: "Question 3", exact: false }).click();
    await page.getByRole("radio").nth(1).click();
    await page.getByRole("button", { name: "Question 4", exact: false }).click();
    await page.getByPlaceholder("Type your answer...").fill("Assets and liabilities both increase by the same amount, so the equation stays balanced.");
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, `exam-taking-${label}.png`) });
    await ctx.close();
  });

  test(`exam review ${label}`, async ({ browser }) => {
    test.setTimeout(300000);
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addCookies([{ name: "learn-at", value: encodeURIComponent(JSON.stringify(await session())), domain: "localhost", path: "/" }]);
    const page = await ctx.newPage();
    const answers = questions.map((q, i) => ({ qId: q.qId, answer: i % 3 === 0 ? "Assets are recorded at market value only" : i === 3 ? "It stays balanced." : i === 5 ? "" : q.correctAnswer }));
    await page.route(/\/exams\/e1$/, (r) => r.fulfill(json({ success: true, exam: { ...examBase, submission: { status: "COMPLETED", score: 28, maxScore: 50, startedAt: Date.now() - 31 * 60000, submittedAt: Date.now() - 60000, strikes: 2, feedback: "Good attempt. Revise the going concern and accrual concepts.", answers } } })));
    await page.goto(`${BASE}/take-exam/e1?review=1`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.getByText("Final score").waitFor({ timeout: 120000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, `exam-result-${label}.png`), fullPage: true });
    await ctx.close();
  });

  test(`notifications + error ${label}`, async ({ browser }) => {
    test.setTimeout(300000);
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addCookies([{ name: "learn-at", value: encodeURIComponent(JSON.stringify(await session())), domain: "localhost", path: "/" }]);
    const page = await ctx.newPage();
    const now = Date.now();
    const mk = (i, cat, title, msg, ago, read) => ({ id: "n" + i, category: cat, title, message: msg, read, createdAt: new Date(now - ago).toISOString(), metadata: {} });
    await page.route(/\/notifications$/, (r) => r.request().resourceType() === "document" ? r.continue() : r.fulfill(json({ success: true, notifications: [
      mk(1, "CLASS", "Class starting soon", "Accounts - Achiever XI-A begins in 15 minutes.", 5 * 60000, false),
      mk(2, "EXAM", "New exercise published", "Accounts Unit Test 3 is now available.", 3 * 3600000, false),
      mk(3, "BROADCAST", "Holiday notice", "The centre will be closed on Friday.", 26 * 3600000, true),
      mk(4, "CHAT", "New message", "Mr. Sharma replied to your doubt.", 4 * 86400000, true),
      mk(5, "BATCH", "Batch update", "You have been moved to section B.", 12 * 86400000, true),
    ] })));
    await page.goto(`${BASE}/notifications`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.getByText("Class starting soon").first().waitFor({ timeout: 120000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, `notifications-${label}.png`), fullPage: true });

    // Error state: fail the certificates fetch.
    await page.route(/\/student\/certificates/, (r) => r.abort());
    await page.goto(`${BASE}/certificates`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.getByText("Something went wrong").first().waitFor({ timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, `error-state-${label}.png`) });

    // Loading screen: hold the first session-dependent API call.
    const ctx2 = await browser.newContext({ viewport: vp });
    const page2 = await ctx2.newPage();
    await ctx2.addCookies([{ name: "learn-at", value: encodeURIComponent(JSON.stringify(await session())), domain: "localhost", path: "/" }]);
    await page2.route(/\/student\/exams$/, () => {});
    await page2.goto(`${BASE}/exercises`, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page2.waitForTimeout(3000);
    await page2.screenshot({ path: path.join(SHOTS, `loading-${label}.png`) });
    await ctx2.close();
    await ctx.close();
  });
}
