// @ts-check
// Live-class / recordings redesign QA. One frontend dev server at a time:
//   APP=class npx playwright test classroom-redesign-qa   (needs class on :3108)
//   APP=teach npx playwright test classroom-redesign-qa   (needs teach on :3107)
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const APP = process.env.APP || "class";
const TAG = process.env.TAG || "after";
const CFG = {
  class: { url: "http://localhost:3108", cookie: "learn-at", email: "student@srcc.example", password: "QaTest#2026Student", envDir: "class" },
  teach: { url: "http://localhost:3107", cookie: "host-at", email: "teacher2@srcc.example", password: "QaTest12345!", envDir: "teach" },
}[APP];

const CLASS_ID = process.env.CLASS_ID;
const SHOTS = path.join(__dirname, "..", "screenshots", "classroom-redesign");

function envVal(key) {
  const txt = readFileSync(path.join(__dirname, "..", "..", "..", "frontends", CFG.envDir, ".env.local"), "utf8");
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

// Student join is refused until the teacher has started the session; start it
// server-side (same call TeacherClassroom's page makes) so a single-frontend
// QA run needs only one dev server.
async function startSessionAsTeacher() {
  const base = envVal("NEXT_PUBLIC_API_BASE_URL") || "http://localhost:3101";
  const login = await fetch(`${envVal("NEXT_PUBLIC_SUPABASE_URL")}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: envVal("NEXT_PUBLIC_SUPABASE_ANON_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teacher2@srcc.example", password: "QaTest12345!" }),
  }).then((r) => r.json());
  const res = await fetch(`${base}/teacher/rooms/${CLASS_ID}/join`, { method: "POST", headers: { Authorization: `Bearer ${login.access_token}` } });
  console.log("[startSessionAsTeacher]", res.status);
}

async function newAuthedContext(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const session = await mintSession();
  await ctx.addCookies([{ name: CFG.cookie, value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/", secure: false }]);
  return ctx;
}

test(`${APP}: live classroom chrome - prejoin, joined, panel tabs, controls`, async ({ browser }) => {
  test.setTimeout(150000);
  if (APP === "class") await startSessionAsTeacher();
  const ctx = await newAuthedContext(browser);
  const page = await ctx.newPage();
  await page.goto(`${CFG.url}/classroom/${CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-prejoin.png`) });

  const join = page.getByRole("button", { name: /^Join Class$/i });
  await join.click({ timeout: 20000 }).catch((e) => console.log("no Join Class button:", e.message.split("\n")[0]));
  await page.waitForTimeout(10000);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-joined.png`) });

  await expect(page.locator("video").first()).toBeVisible({ timeout: 25000 });

  // Chat tab round-trip (self-echo through the WS relay).
  await page.getByRole("tab", { name: /chat/i }).first().click({ timeout: 8000 });
  await page.waitForTimeout(1500);
  const input = page.getByPlaceholder(/type a message/i);
  await expect(input).toBeVisible({ timeout: 8000 });
  const marker = `QA-REDESIGN-${Date.now()}`;
  await input.fill(marker);
  await input.press("Enter");
  await expect(page.getByText(marker).first()).toBeVisible({ timeout: 12000 });
  await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-chat.png`) });
  console.log('bubble bg:', await page.getByText(marker).first().evaluate((el) => getComputedStyle(el).backgroundColor + ' | var=' + getComputedStyle(el).getPropertyValue('--chat-bubble-local') + ' | inline=' + el.getAttribute('style')));

  // Responsive + state sweep (same joined session, viewport resized).
  for (const [label, w, h] of [["wide", 1920, 1080], ["laptop", 1280, 720], ["tablet", 820, 1180], ["mobile", 390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-vp-${label}.png`) });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(800);
  const panelToggle = page.getByRole("button", { name: /^Panel$/i }).first();
  if (await panelToggle.count()) {
    await panelToggle.click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-panel-closed.png`) });
    await panelToggle.click();
    await page.getByRole("tab", { name: /people/i }).first().click().catch(() => {});
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-panel-people.png`) });
  }
  const fs = page.getByRole("button", { name: /^Fullscreen$/i }).first();
  if (await fs.count()) {
    await fs.click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-fullscreen.png`) });
    await page.keyboard.press("Escape");
  }

  // Controls present + toggling mic/cam does not crash.
  for (const name of [/mic/i, /cam/i]) {
    const b = page.getByRole("button", { name }).first();
    if (await b.count()) await b.click({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-controls-toggled.png`) });

  // Whiteboard canvas mounted (Excalidraw) when class is in whiteboard mode.
  const canvasCount = await page.locator("canvas").count();
  console.log(`[${APP}] canvas count: ${canvasCount}`);
  await ctx.close();
});

test(`${APP}: recordings library`, async ({ browser }) => {
  test.setTimeout(90000);
  const ctx = await newAuthedContext(browser);
  const page = await ctx.newPage();
  await page.goto(`${CFG.url}/recordings`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-recordings-library.png`), fullPage: true });

  const first = page.locator('a[href*="/recordings/"]').first();
  if (await first.count()) {
    await first.click();
    await page.waitForTimeout(12000);
    await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-recording-player.png`), fullPage: true });
  } else {
    console.log(`[${APP}] no recording links on library page`);
  }
  await ctx.close();
});

test(`${APP}: navbar consistency shots`, async ({ browser }) => {
  test.setTimeout(90000);
  const ctx = await newAuthedContext(browser);
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${CFG.url}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-nav-dashboard.png`) });
  await page.goto(`${CFG.url}/classroom/${CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(9000);
  await page.screenshot({ path: path.join(SHOTS, `${APP}-${TAG}-nav-prejoin.png`) });
  await ctx.close();
});
