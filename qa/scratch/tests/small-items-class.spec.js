// @ts-check
// Student side: certificate wall shows the admin-issued cert; /resources groups the note under its topic.
// Run AFTER admin + teach specs. class dev server :3108, gateway :3101.
const { test, expect } = require("@playwright/test");
const { SHOTS, login, api, readState, CREDS, BATCH_ID, ctxWithCookie } = require("./small-items-lib");

const CLASS = "http://localhost:3108";

test("student sees certificate + topic-grouped resource", async ({ browser }) => {
  test.setTimeout(900000);
  const st = readState();
  expect(st.certTitle && st.noteFile, "run admin + teach small-items specs first").toBeTruthy();
  const session = await login(...CREDS.student);
  const ctx = await ctxWithCookie(browser, "learn-at", session);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(`${CLASS}/certificates`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText(st.certTitle)).toBeVisible({ timeout: 240000 });
  await page.screenshot({ path: `${SHOTS}/cert-student-1-wall.png`, fullPage: true });

  await page.goto(`${CLASS}/resources`, { waitUntil: "domcontentloaded" });
  // pick the seeded batch if the student has several
  const batchSel = page.getByRole("button", { name: /Select batch/ });
  if (await batchSel.count()) {
    await batchSel.click();
    await page.getByRole("option", { name: /Achiever XI - A \(Economics\)/ }).click();
  }
  await expect(page.getByText(st.noteFile)).toBeVisible({ timeout: 240000 });
  const groupHeading = page.getByText(st.topic, { exact: false }).first();
  await expect(groupHeading).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/res-student-1-grouped.png`, fullPage: true });

  // API truth: file sits under the QA topic group, not Uncategorized
  const r = await api("GET", `/batches/${BATCH_ID}/resources`, session.access_token);
  const g = r.json.groups.find((x) => x.notes.some((n) => n.fileName === st.noteFile));
  expect(g?.title || g?.topicTitle || JSON.stringify(g)).toContain("QA Topic");
  expect(errors).toEqual([]);
});
