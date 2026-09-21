import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./admin-session.json");
const { browser, page } = await newCtx(3109, "admin-at", session);
page.on("response", r => { if (r.url().includes("/admin/batches") && r.request().method() !== "GET") console.log("RESP:", r.status(), r.request().method(), r.url()); });

await page.goTo("/batches", 10000);
await page.getByText("Achiever XI - A (Accounts)").first().locator("xpath=ancestor::div[contains(@class,'rounded')][1]").getByText("Edit batch").click().catch(async () => {
  await page.getByRole("button", { name: "Edit batch" }).first().click();
});
await page.waitForTimeout(1500);

const t = await bodyText(page);
const idx = t.indexOf("Weekly schedule");
console.log("SNIPPET:", t.slice(idx - 20, idx + 400));
await browser.close();
