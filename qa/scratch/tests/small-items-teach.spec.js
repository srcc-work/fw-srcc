// @ts-check
// Teacher uploads a note tagged to a topic via the schedule -> Set Agenda modal.
// Run AFTER small-items-admin.spec.js (it seeds the QA topic). teach dev server :3107, gateway :3101.
const { test, expect } = require("@playwright/test");
const { SHOTS, login, api, writeState, CREDS, ctxWithCookie } = require("./small-items-lib");

const TEACH = "http://localhost:3107";
const TOPIC = "QA Topic - Chapter 1";
const FILE = `qa-notes-${Date.now()}.pdf`;

test("teacher tags an uploaded note to a topic", async ({ browser }) => {
  test.setTimeout(1200000);
  const session = await login(...CREDS.teacher);
  const ctx = await ctxWithCookie(browser, "host-at", session);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(`${TEACH}/schedule`, { waitUntil: "domcontentloaded" });
  const setAgenda = page.getByRole("button", { name: /Set Agenda/ });
  await expect(setAgenda.first()).toBeVisible({ timeout: 240000 });
  await page.screenshot({ path: `${SHOTS}/res-teach-1-schedule.png`, fullPage: true });

  // find the class whose batch carries the QA topic
  const n = Math.min(await setAgenda.count(), 12);
  let found = false;
  for (let i = 0; i < n && !found; i++) {
    await setAgenda.nth(i).click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByText("Session Agenda & Notes")).toBeVisible({ timeout: 60000 });
    await page.waitForTimeout(6000); // topics fetch (slow API)
    if (await dlg.getByRole("button", { name: /Tag to topic/ }).count()) { found = true; break; }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
  expect(found, "no visible class in the schedule has topics for its batch").toBe(true);

  const dlg = page.getByRole("dialog");
  await dlg.getByRole("button", { name: /Tag to topic/ }).click();
  await page.getByRole("option", { name: TOPIC }).first().click();
  await page.screenshot({ path: `${SHOTS}/res-teach-2-topic-picked.png` });

  // hidden file input
  await dlg.locator('input[type="file"]').setInputFiles({
    name: FILE,
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.1\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"),
  });
  await expect(dlg.getByText(FILE)).toBeVisible({ timeout: 240000 });
  await page.screenshot({ path: `${SHOTS}/res-teach-3-uploaded.png` });
  writeState({ noteFile: FILE, topic: TOPIC });
  expect(errors).toEqual([]);
});
