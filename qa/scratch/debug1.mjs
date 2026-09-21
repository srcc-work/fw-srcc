import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";

const session = loadSession("student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);
await page.goTo("/assignments", 9000);
console.log("URL:", page.url());
console.log("errors:", page.errors);
await page.screenshot({ path: "../screenshots/class/_debug1.png", fullPage: true });
console.log("text sample:", (await bodyText(page)).slice(0, 300));
await browser.close();
