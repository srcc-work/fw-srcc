import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";
import { mkdirSync } from "fs";

const session = loadSession("teacher1-session.json");
const OUT = "../screenshots/teach";
mkdirSync(OUT, { recursive: true });

const { browser, context, page } = await newCtx(3107, "host-at", session);
await page.goTo("/schedule", 9000);
const text = await bodyText(page);
await page.screenshot({ path: `${OUT}/schedule-list.png`, fullPage: true });
console.log(`len=${text.length} errors=${JSON.stringify(page.errors.slice(0, 5))}`);
await browser.close();
console.log("DONE");
