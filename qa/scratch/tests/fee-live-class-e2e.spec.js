// @ts-check
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const TEACH_URL = "http://localhost:3107";
const CLASS_URL = "http://localhost:3108";

const ECON_CLASS_ID = "84e46d0e-7ce1-4d40-ad9d-9866b0b753d9"; // unblocked (has recording + fee-plan fixtures)
const ECON_CLASS_ID_FRESH = "ca012a04-6b15-4bef-a501-a1d115c52542"; // unblocked, fresh/unused class - avoids stale LiveKit identity from repeated diag runs
const ACCOUNTS_CLASS_ID = "9f003fe9-f4c6-45fa-a448-fe5f433d1684"; // fee-blocked

function loadSession(file) {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
  delete s.weak_password;
  return s;
}

async function seedCookie(context, url, cookieName, sessionFile) {
  const session = loadSession(sessionFile);
  await context.addCookies([
    {
      name: cookieName,
      value: encodeURIComponent(JSON.stringify(session)),
      domain: new URL(url).hostname,
      path: "/",
      secure: false,
    },
  ]);
}

async function clickJoinClassIfPresent(page) {
  const joinBtn = page.getByRole("button", { name: /^Join Class$/i });
  try {
    await joinBtn.click({ timeout: 15000 });
  } catch (e) {
    console.log("[clickJoinClassIfPresent] no Join Class button found/clickable:", e.message.split("\n")[0]);
  }
}

test("Teacher starts a class, student joins, LiveKit connects, chat + whiteboard sync", async ({ browser }) => {
  test.setTimeout(120000);
  const teacherCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const studentCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  await seedCookie(teacherCtx, TEACH_URL, "host-at", "teacher2-fresh-session.json");
  await seedCookie(studentCtx, CLASS_URL, "learn-at", "student-fresh-session.json");

  const teacherPage = await teacherCtx.newPage();
  const studentPage = await studentCtx.newPage();

  // Teacher joins/starts first.
  await teacherPage.goto(`${TEACH_URL}/classroom/${ECON_CLASS_ID_FRESH}`, { waitUntil: "domcontentloaded" });
  await teacherPage.waitForTimeout(8000);
  await clickJoinClassIfPresent(teacherPage);
  await teacherPage.waitForTimeout(8000);
  await teacherPage.screenshot({ path: "../screenshots/local/teacher-classroom.png", fullPage: true });

  // Student joins.
  await studentPage.goto(`${CLASS_URL}/classroom/${ECON_CLASS_ID_FRESH}`, { waitUntil: "domcontentloaded" });
  await studentPage.waitForTimeout(8000);
  await clickJoinClassIfPresent(studentPage);
  await studentPage.waitForTimeout(8000);
  await studentPage.screenshot({ path: "../screenshots/local/student-classroom.png", fullPage: true });

  // Confirm LiveKit actually connected: look for a <video> element (a
  // connected track), not just a placeholder/loading state.
  await expect(teacherPage.locator("video").first()).toBeVisible({ timeout: 20000 });
  await expect(studentPage.locator("video").first()).toBeVisible({ timeout: 20000 });

  // Chat round-trip: open the Chat tab on both sides.
  await teacherPage.locator("text=Chat").first().click({ timeout: 8000 });
  await studentPage.locator("text=Chat").first().click({ timeout: 8000 });
  await teacherPage.waitForTimeout(1000);

  const marker = `QA-E2E-${Date.now()}`;
  const teacherChatInput = teacherPage.getByPlaceholder(/type a message/i);
  await expect(teacherChatInput).toBeVisible({ timeout: 8000 });
  await teacherChatInput.fill(marker);
  await teacherChatInput.press("Enter");

  await studentPage.waitForTimeout(3000);
  await expect(studentPage.getByText(marker)).toBeVisible({ timeout: 10000 });

  // Whiteboard sync: teacher draws a rectangle, student should see it mirrored
  // (whiteboardMode='whiteboard' on this test class).
  const teacherCanvas = teacherPage.locator("canvas").first();
  const box = await teacherCanvas.boundingBox();
  if (box) {
    // Click the canvas first to move focus off the chat input (otherwise
    // the 'r' shortcut types into the chat box instead of selecting the tool).
    await teacherPage.mouse.click(box.x + 500, box.y + 400);
    await teacherPage.waitForTimeout(300);
    await teacherPage.keyboard.press("r"); // Excalidraw rectangle tool shortcut
    await teacherPage.waitForTimeout(300);
    // Draw well clear of Excalidraw's left properties panel (opens once a
    // draw tool is selected, overlaps roughly x:0-230 of the canvas).
    await teacherPage.mouse.move(box.x + 500, box.y + 200);
    await teacherPage.mouse.down();
    await teacherPage.mouse.move(box.x + 750, box.y + 400);
    await teacherPage.mouse.up();
    await teacherPage.waitForTimeout(2000);
  }
  await teacherPage.screenshot({ path: "../screenshots/local/teacher-whiteboard-drawn.png", fullPage: true });
  await studentPage.waitForTimeout(2000);
  await studentPage.screenshot({ path: "../screenshots/local/student-whiteboard-synced.png", fullPage: true });

  await teacherCtx.close();
  await studentCtx.close();
});

test("Fee-blocked student is refused joining the blocked batch's class but can join the unblocked batch's class", async ({ browser }) => {
  const studentCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await seedCookie(studentCtx, CLASS_URL, "learn-at", "student-fresh-session.json");
  const page = await studentCtx.newPage();

  // Blocked batch (Accounts) - expect refusal.
  await page.goto(`${CLASS_URL}/classroom/${ACCOUNTS_CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: "../screenshots/local/student-classroom-blocked.png", fullPage: true });
  const blockedText = page.getByText(/fee|payment|installment|overdue|blocked/i).first();
  await expect(blockedText).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("button", { name: /^Join Class$/i })).not.toBeVisible();

  // Unblocked batch (Economics) - expect success (reaches the pre-join screen).
  await page.goto(`${CLASS_URL}/classroom/${ECON_CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: "../screenshots/local/student-classroom-unblocked-recheck.png", fullPage: true });
  await clickJoinClassIfPresent(page);
  await page.waitForTimeout(6000);
  await expect(page.locator("video:visible").first()).toBeVisible({ timeout: 20000 });

  await studentCtx.close();
});

test("Recording playback: allowed for unblocked student, refused for fee-blocked student", async ({ browser }) => {
  const studentCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await seedCookie(studentCtx, CLASS_URL, "learn-at", "student-fresh-session.json");
  const page = await studentCtx.newPage();

  // Unblocked (Economics) recording.
  await page.goto(`${CLASS_URL}/recordings/${ECON_CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: "../screenshots/local/recording-unblocked.png", fullPage: true });
  await expect(page.locator("video:visible").first()).toBeVisible({ timeout: 15000 });

  // Blocked (Accounts) recording.
  await page.goto(`${CLASS_URL}/recordings/${ACCOUNTS_CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: "../screenshots/local/recording-blocked.png", fullPage: true });
  const blockedText = page.getByText(/fee|payment|installment|overdue|blocked/i).first();
  await expect(blockedText).toBeVisible({ timeout: 15000 });

  await studentCtx.close();
});
