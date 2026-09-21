import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";
import { mkdirSync } from "fs";
const session = loadSession("admin-session.json");
const OUT = "../screenshots/admin";
mkdirSync(OUT, { recursive: true });
const { browser, context, page } = await newCtx(3109, "admin-at", session);
const routes = ["payroll", "reports", "referral", "promo-codes", "site-content", "attendance", "doubts", "cohorts", "audit-logs", "email-settings"];
for (const r of routes) {
  await page.goTo(`/${r}`, 3500);
  const text = await bodyText(page);
  console.log(`[${r}] len=${text.length} errors=${JSON.stringify(page.errors.slice(0,2))}`);
  await page.screenshot({ path: `${OUT}/${r}-recheck.png`, fullPage: false });
  page.errors.length = 0;
}
await browser.close();
console.log("DONE");
