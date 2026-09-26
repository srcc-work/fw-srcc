// @ts-check
// Replayer + recordings library recompose QA. One frontend dev server at a time:
//   APP=admin npx playwright test replayer-recompose-qa   (admin on :3109)
//   APP=class npx playwright test replayer-recompose-qa   (class on :3108)
//   APP=teach npx playwright test replayer-recompose-qa   (teach on :3107)
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const APP = process.env.APP || "admin";
const CFG = {
  class: { url: "http://localhost:3108", cookie: "learn-at", email: "student@srcc.example", password: "QaTest#2026Student" },
  teach: { url: "http://localhost:3107", cookie: "host-at", email: "teacher2@srcc.example", password: "QaTest12345!" },
  admin: { url: "http://localhost:3109", cookie: "admin-at", email: "admin@srcc.example", password: "QaTest#2026Admin" },
}[APP];

const CLASS_ID = process.env.CLASS_ID || "84e46d0e-7ce1-4d40-ad9d-9866b0b753d9";
const SHOTS = path.join(__dirname, "..", "screenshots", "replayer-recompose");

function envVal(key) {
  const txt = readFileSync(path.join(__dirname, "..", "..", "..", "frontends", APP, ".env.local"), "utf8");
  const m = txt.match(new RegExp(`^${key}=(.*)$`, "m"));
  return m ? m[1].trim() : "";
}

async function mintSession() {
  const res = await fetch(`${envVal("NEXT_PUBLIC_SUPABASE_URL")}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: envVal("NEXT_PUBLIC_SUPABASE_ANON_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ email: CFG.email, password: CFG.password }),
  });
  const s = await res.json();
  if (!s.access_token) throw new Error("login failed: " + JSON.stringify(s).slice(0, 200));
  delete s.weak_password;
  return s;
}

async function authedContext(browser, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const session = await mintSession();
  await ctx.addCookies([{ name: CFG.cookie, value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/", secure: false }]);
  return ctx;
}

test.describe.configure({ mode: "serial" });

test(`${APP}: recordings library`, async ({ browser }) => {
  test.setTimeout(240000);
  const ctx = await authedContext(browser);
  const page = await ctx.newPage();
  await page.goto(`${CFG.url}/recordings`, { waitUntil: "domcontentloaded" });
  await page.getByText(/Latest session|No recordings found/).first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-library-desktop.png`), fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-library-mobile.png`), fullPage: false });
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await ctx.close();
});

test(`${APP}: replayer states`, async ({ browser }) => {
  test.setTimeout(300000);
  const ctx = await authedContext(browser);
  const page = await ctx.newPage();
  await page.goto(`${CFG.url}/recordings/${CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("slider", { name: "Seek" }).waitFor({ timeout: 150000 }).catch(() => {});
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-replayer-panel-open.png`) });

  // People tab
  await page.getByRole("tab", { name: /People/ }).click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-replayer-people.png`) });

  // Panel closed
  await page.getByRole("button", { name: /Panel|Hide panel/ }).first().click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-replayer-panel-closed.png`) });

  // Play + scrub interaction
  await page.getByRole("button", { name: "Play" }).click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-replayer-playing.png`) });
  await page.getByRole("button", { name: "Pause" }).click({ timeout: 5000 }).catch(() => {});

  // Fullscreen (in-app overlay)
  await page.getByRole("button", { name: /^Fullscreen$/ }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-replayer-fullscreen.png`) });
  await page.getByRole("button", { name: "Exit fullscreen" }).first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(500);

  // Mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-replayer-mobile.png`) });
  await ctx.close();
});

test(`${APP}: replayer with many participants + long names (mocked payload)`, async ({ browser }) => {
  test.setTimeout(300000);
  const ctx = await authedContext(browser);
  const page = await ctx.newPage();
  await page.route("**/whiteboard/replay/**", async (route) => {
    const res = await route.fetch();
    const json = await res.json();
    if (json.success) {
      const t0 = json.sessionStart || Date.now();
      const extra = Array.from({ length: 30 }, (_, i) => ({
        id: "qa-msg-" + i,
        content: i % 4 === 0 ? "A very long message without any natural break points to check wrapping behaviour: " + "supercalifragilisticexpialidocious".repeat(3) : "Question number " + (i + 1) + " about the topic?",
        senderName: i % 3 === 0 ? "Bartholomew Maximilian Fitzgerald-Montgomery the Third" : "Student " + (i + 1),
        senderRole: i % 5 === 0 ? "TEACHER" : "STUDENT",
        timestamp: t0 + i * 1000,
        createdAt: new Date(t0 + i * 1000).toISOString(),
      }));
      json.chatMessages = [...(json.chatMessages || []), ...extra];
      json.totalDuration = Math.max(json.totalDuration || 0, 60);
    }
    await route.fulfill({ response: res, json });
  });
  await page.goto(`${CFG.url}/recordings/${CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("slider", { name: "Seek" }).waitFor({ timeout: 150000 }).catch(() => {});
  await page.waitForTimeout(4000);
  await page.getByRole("tab", { name: /Chat/ }).click({ timeout: 5000 }).catch(() => {});
  await page.getByRole("slider", { name: "Seek" }).evaluate((el) => { el.value = String(el.max); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }).catch(() => {});
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-replayer-long-chat.png`) });
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await ctx.close();
});

test(`${APP}: replayer fee-blocked 403 state (mocked)`, async ({ browser }) => {
  test.setTimeout(120000);
  const ctx = await authedContext(browser);
  const page = await ctx.newPage();
  await page.route("**/whiteboard/replay/**", (route) =>
    route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ success: false, feeBlocked: true, error: "Fees overdue for this batch. Please clear the pending installment." }) }),
  );
  await page.goto(`${CFG.url}/recordings/${CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.getByText(/Access Paused|No Recording Available/).first().waitFor({ timeout: 150000 }).catch(() => {});
  await page.screenshot({ path: path.join(SHOTS, `${APP}-replayer-feeblocked.png`) });
  if (APP === "class") await expect(page.getByText("Access Paused")).toBeVisible();
  await ctx.close();
});
