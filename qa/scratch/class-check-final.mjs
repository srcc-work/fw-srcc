import { newCtx, loadSession } from "./lib-helpers.mjs";

const session = loadSession("./class-check-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

async function shot(url, name) {
    await page.goTo(url, 8000);
    await page.screenshot({ path: `class-check-${name}.png`, fullPage: true });
}

await shot("/", "dashboard");
await shot("/batches", "batches");
await shot("/chat", "chat");
await shot("/notifications", "notifications");

console.log("URL_AFTER_LOAD:", page.url());
console.log("ERRORS:", JSON.stringify(page.errors, null, 2));
await browser.close();
