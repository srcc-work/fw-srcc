import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";

const session = loadSession("student-session.json");
const OUT = "../screenshots/class";

const { browser, page } = await newCtx(3108, "learn-at", session);
await page.goTo("/schedule", 9000);
const text = await bodyText(page);
await page.screenshot({ path: `${OUT}/schedule-list.png`, fullPage: true });
console.log(`[schedule] len=${text.length} errors=${JSON.stringify(page.errors.slice(0, 3))}`);
await browser.close();
console.log("DONE");
