import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);
page.on("response", r => { if (r.url().includes("/admin/batches") && r.request().method() !== "GET") console.log("RESP:", r.status(), r.request().method(), r.url()); });

await page.goTo("/batches", 10000);
const t0 = await bodyText(page);
console.log("BATCH_LIST_ORDER:", t0.slice(t0.indexOf("Achiever XI - A"), t0.indexOf("Achiever XI - A") + 1200));

await page.getByRole("button", { name: "Edit batch" }).first().click();
await page.waitForTimeout(1500);

const timeInputs = page.locator('input[type="time"]');
console.log("TIME_COUNT:", await timeInputs.count());
const v0 = await timeInputs.nth(0).inputValue();
const v1 = await timeInputs.nth(1).inputValue();
console.log("CURRENT_TIMES:", v0, v1);

await timeInputs.nth(0).fill("18:15");
await timeInputs.nth(1).fill("19:15");
await page.waitForTimeout(500);

await page.getByRole("button", { name: /Save/i }).last().click();
await page.waitForTimeout(20000);

const t = await bodyText(page);
console.log("HAS_1815:", t.includes("18:15") || t.includes("6:15"));
await browser.close();
