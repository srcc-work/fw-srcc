// @ts-check
// Admin side: FAQs tab CRUD via UI + manual certificate issue via UI.
// Needs admin dev server on :3109 and gateway :3101. Writes small-items-state.json.
const { test, expect } = require("@playwright/test");
const { SHOTS, login, api, writeState, CREDS, BATCH_ID, ctxWithCookie } = require("./small-items-lib");

const ADMIN = "http://localhost:3109";
const Q = `QA FAQ ${Date.now()}`;

test("admin FAQs tab: create, edit, delete", async ({ browser }) => {
  test.setTimeout(900000);
  const session = await login(...CREDS.admin);
  const ctx = await ctxWithCookie(browser, "admin-at", session);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(`${ADMIN}/site-content`, { waitUntil: "domcontentloaded" });
  await page.getByRole("tab", { name: "FAQs" }).or(page.getByText("FAQs", { exact: true })).first().click({ timeout: 180000 });
  await expect(page.getByRole("button", { name: /Add FAQ/ })).toBeVisible({ timeout: 180000 });
  await page.screenshot({ path: `${SHOTS}/faq-admin-1-list.png`, fullPage: true });

  // create
  await page.getByRole("button", { name: /Add FAQ/ }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Question").fill(Q);
  await dlg.getByLabel("Answer").fill("QA answer body");
  await dlg.getByLabel(/Category/).fill("QA");
  await page.screenshot({ path: `${SHOTS}/faq-admin-2-modal.png` });
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(Q)).toBeVisible({ timeout: 180000 });

  // edit (aria-label added to the icon button in this pass)
  await page.getByRole("button", { name: `Edit ${Q}` }).click();
  await page.getByRole("dialog").getByLabel("Answer").fill("QA answer edited");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 180000 });

  // public API sees it (visible default) with edited answer
  const pub = await fetch("http://localhost:3101/site-content").then((r) => r.json());
  const row = (pub.faqs || []).find((f) => f.question === Q);
  expect(row?.answer).toBe("QA answer edited");

  // delete
  await page.getByRole("button", { name: `Delete ${Q}` }).click();
  await expect(page.getByText("will be removed from the live site")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/faq-admin-3-confirm.png` });
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText(Q)).toHaveCount(0, { timeout: 180000 });
  const pub2 = await fetch("http://localhost:3101/site-content").then((r) => r.json());
  expect((pub2.faqs || []).some((f) => f.question === Q)).toBe(false);
  expect(errors).toEqual([]);
});

test("admin issues a certificate manually via UI", async ({ browser }) => {
  test.setTimeout(900000);
  const session = await login(...CREDS.admin);
  const ctx = await ctxWithCookie(browser, "admin-at", session);
  const page = await ctx.newPage();
  const title = `QA Certificate ${Date.now()}`;

  await page.goto(`${ADMIN}/certificates`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Issue certificate" }).first().click({ timeout: 180000 });
  const dlg = page.getByRole("dialog");
  await page.waitForTimeout(25000); // student/batch option lists load async (slow API)
  await dlg.getByRole("button", { name: /Student/ }).click();
  await page.getByRole("option", { name: /SRCC Student/ }).first().click();
  await dlg.getByRole("button", { name: /No batch/ }).click();
  await page.getByRole("option", { name: /Achiever XI - A \(Economics\)/ }).first().click();
  await dlg.getByLabel("Certificate title").fill(title);
  await page.screenshot({ path: `${SHOTS}/cert-admin-1-modal.png` });
  await dlg.getByRole("button", { name: "Issue certificate" }).click();
  await expect(page.getByText(title)).toBeVisible({ timeout: 180000 });
  await page.screenshot({ path: `${SHOTS}/cert-admin-2-issued.png`, fullPage: true });

  const list = await api("GET", "/admin/certificates", session.access_token);
  const cert = list.json.certificates.find((c) => c.title === title);
  expect(cert).toBeTruthy();
  const stu = await login(...CREDS.student);
  const mine = await api("GET", "/student/certificates", stu.access_token);
  const sc = mine.json.certificates.find((c) => c.title === title);
  expect(sc, "student API should list the new certificate").toBeTruthy();
  const certCode = (sc.verifyUrl || "").split("/verify/")[1];
  expect(certCode).toBeTruthy();
  writeState({ certTitle: title, certCode });

  // topic for resources spec (teacher side) - seeded via admin API
  const t = await api("POST", `/admin/batches/${BATCH_ID}/topics`, session.access_token, { title: "QA Topic - Chapter 1" });
  writeState({ topicSeed: t.status });
});
