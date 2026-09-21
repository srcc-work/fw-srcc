import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";
import { mkdirSync } from "fs";

const session = loadSession("teacher1-session.json");
const OUT = "../screenshots/teach";
mkdirSync(OUT, { recursive: true });

const { browser, context, page } = await newCtx(3107, "host-at", session);

await page.goTo("/", 9000);
const text = await bodyText(page);
console.log(`[dashboard] len=${text.length} errors=${JSON.stringify(page.errors.slice(0, 3))}`);
await page.screenshot({ path: `${OUT}/header-dashboard.png`, clip: { x: 0, y: 0, width: 1440, height: 300 } });

const buttons = await page.locator("header button").all();
await buttons[buttons.length - 1].click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/header-avatar-menu-open.png`, clip: { x: 0, y: 0, width: 1440, height: 300 } });

await browser.close();
console.log("DONE");
