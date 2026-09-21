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
await page.locator('input[type="number"]').nth(1).fill("8000").catch(()=>{});

await page.getByText("Search teachers").click();
await page.waitForTimeout(500);
await page.locator('span.truncate', { hasText: "Priya Sharma" }).click();
await page.waitForTimeout(300);
await page.keyboard.press("Escape");

await page.getByText("Search students").click();
await page.waitForTimeout(500);
await page.locator('span.truncate', { hasText: "SRCC Student" }).first().click();
await page.waitForTimeout(300);
await page.keyboard.press("Escape");

await page.waitForTimeout(500);
await page.getByRole("button", { name: "Add slot" }).click();
await page.waitForTimeout(800);

const timeInputs = page.locator('input[type="time"]');
await timeInputs.nth(0).fill("15:00");
await timeInputs.nth(1).fill("16:00");
await page.waitForTimeout(300);

const t = await bodyText(page);
console.log("SLOT_SNIPPET:", t.slice(t.indexOf("Weekly schedule") - 20, t.indexOf("Weekly schedule") + 400));
await browser.close();
