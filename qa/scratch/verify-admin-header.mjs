import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";
import { mkdirSync } from "fs";

const session = loadSession("admin-session.json");
const OUT = "../screenshots/admin";
mkdirSync(OUT, { recursive: true });

const { browser, context, page } = await newCtx(3109, "admin-at", session);

await page.goTo("/dashboard", 18000);
const text = await bodyText(page);
console.log(`[dashboard] len=${text.length} errors=${JSON.stringify(page.errors.slice(0, 3))}`);
await page.screenshot({ path: `${OUT}/header-dashboard.png`, clip: { x: 0, y: 0, width: 1440, height: 300 } });

await browser.close();
console.log("DONE");
