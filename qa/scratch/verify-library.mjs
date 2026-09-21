import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";
import { mkdirSync } from "fs";

const session = loadSession("student-session.json");
const OUT = "../screenshots/class";
mkdirSync(OUT, { recursive: true });

const { browser, context, page } = await newCtx(3108, "learn-at", session);
await page.goTo("/library", 9000);
const text = await bodyText(page);
await page.screenshot({ path: `${OUT}/library.png`, fullPage: true });
console.log(`len=${text.length} errors=${JSON.stringify(page.errors.slice(0, 5))}`);
await browser.close();
console.log("DONE");
