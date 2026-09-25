import { newProdCtx, loadSession } from "./prod-lib.mjs";
console.log("launching...");
const session = loadSession("admin-session.json");
const { browser, page } = await newProdCtx("https://admin-srcclms.vercel.app", "admin-at", session);
page.setDefaultTimeout(15000);
console.log("context ready, navigating...");

await page.goTo("/cohorts");
console.log("navigated, url:", page.url());
await page.screenshot({ path: "../screenshots/prod/admin-cohorts.png", fullPage: true });
console.log("screenshot 1 done");

const createBtn = page.getByRole("button", { name: /create cohort|add cohort|new cohort/i });
const count = await createBtn.count();
console.log("Create cohort button found:", count > 0, "count:", count);

if (count > 0) {
  await createBtn.first().click({ timeout: 15000 });
  console.log("clicked create button");
  await page.waitForTimeout(1000);
  const bodyText = (await page.textContent("body")) || "";
  console.log("Recording Mode label present:", /recording mode/i.test(bodyText));
  console.log("Economy option present:", /economy \(screenshare only\)/i.test(bodyText));
  await page.screenshot({ path: "../screenshots/prod/admin-cohort-modal-recording-mode.png", fullPage: true });
}

console.log("page errors:", JSON.stringify(page.errors));
console.log("final url:", page.url());
await browser.close();
