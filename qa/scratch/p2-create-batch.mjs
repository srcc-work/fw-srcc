import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);
page.on("response", r => { if (r.url().includes("/admin/batches") && r.request().method() !== "GET") console.log("RESP:", r.status(), r.request().method(), r.url()); });

await page.goTo("/batches", 10000);
await page.getByRole("button", { name: "Create Batch" }).click();
await page.waitForTimeout(1200);

await page.getByPlaceholder('e.g. "Achiever XI - Section A"').fill("Achiever XI - QA Section");

const cohortSelect = page.locator("select").filter({ has: page.locator('option:has-text("Achiever XI -")') }).first();
await cohortSelect.selectOption({ label: "Achiever XI - Accounts, Business Studies, Economics, Applied Maths (XI) - ₹0/mo" });
await page.waitForTimeout(800);

await page.getByPlaceholder('e.g. "A"').fill("QA");

const t1 = await bodyText(page);
console.log("AFTER_COHORT_SNIPPET:", t1.slice(t1.indexOf("Weekly schedule") - 50, t1.indexOf("Weekly schedule") + 600));
await browser.close();
