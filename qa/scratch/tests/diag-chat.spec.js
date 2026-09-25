// @ts-check
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

const TEACH_URL = "http://localhost:3107";
const CLASS_URL = "http://localhost:3108";
const CLASS_ID = "ca012a04-6b15-4bef-a501-a1d115c52542";

function loadSession(file) {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
  delete s.weak_password;
  return s;
}
async function seedCookie(context, url, cookieName, sessionFile) {
  const session = loadSession(sessionFile);
  await context.addCookies([{ name: cookieName, value: encodeURIComponent(JSON.stringify(session)), domain: new URL(url).hostname, path: "/", secure: false }]);
}

test("diag chat roundtrip", async ({ browser }) => {
  test.setTimeout(120000);
  const teacherCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const studentCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await seedCookie(teacherCtx, TEACH_URL, "host-at", "teacher2-fresh-session.json");
  await seedCookie(studentCtx, CLASS_URL, "learn-at", "student-session.json");
  const teacherPage = await teacherCtx.newPage();
  const studentPage = await studentCtx.newPage();
  teacherPage.on("console", (m) => console.log("[T]", m.type(), m.text()));
  studentPage.on("console", (m) => console.log("[S]", m.type(), m.text()));

  await teacherPage.goto(`${TEACH_URL}/classroom/${CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await teacherPage.waitForTimeout(8000);
  await teacherPage.getByRole("button", { name: /^Join Class$/i }).click({ timeout: 15000 }).catch(() => {});
  await teacherPage.waitForTimeout(8000);

  await studentPage.goto(`${CLASS_URL}/classroom/${CLASS_ID}`, { waitUntil: "domcontentloaded" });
  await studentPage.waitForTimeout(8000);
  await studentPage.getByRole("button", { name: /^Join Class$/i }).click({ timeout: 15000 }).catch(() => {});
  await studentPage.waitForTimeout(8000);

  await teacherPage.locator("text=Chat").first().click({ timeout: 8000 });
  await studentPage.locator("text=Chat").first().click({ timeout: 8000 });
  await teacherPage.waitForTimeout(3000); // give chat WS time to open

  const marker = `QA-CHAT-${Date.now()}`;
  const input = teacherPage.getByPlaceholder(/type a message/i);
  await input.fill(marker);
  await input.press("Enter");
  console.log("SENT MARKER:", marker);

  await studentPage.waitForTimeout(8000);
  await studentPage.screenshot({ path: "diag-screenshots/student-after-chat.png", fullPage: true });
  await teacherPage.screenshot({ path: "diag-screenshots/teacher-after-chat.png", fullPage: true });
  const found = await studentPage.getByText(marker).isVisible().catch(() => false);
  console.log("STUDENT SEES MARKER:", found);
});
