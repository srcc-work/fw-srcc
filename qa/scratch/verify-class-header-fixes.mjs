import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";
import { mkdirSync } from "fs";

const session = loadSession("student-session.json");
const OUT = "../screenshots/class";
mkdirSync(OUT, { recursive: true });

const routes = [
  ["doubts", "doubts-fixed"],
  ["notifications", "notifications-fixed"],
  ["profile", "profile-fixed"],
  ["library", "library-fixed"],
  ["dashboard", "dashboard-header"],
];

const { browser, context, page } = await newCtx(3108, "learn-at", session);

for (const [path, name] of routes) {
  await page.goTo(`/${path}`, 9000);
  const text = await bodyText(page);
  const has500 = page.errors.some((e) => e.includes("http 5"));
  const looksEmpty = text.trim().length < 50;
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log(`[${name}] len=${text.length} 5xx=${has500} empty=${looksEmpty} errors=${JSON.stringify(page.errors.slice(0, 3))}`);
  page.errors.length = 0;
}

// Open the avatar-menu dropdown on dashboard for a close-up header shot
await page.goTo("/dashboard", 6000);
const avatarBtn = page.locator("header button:has-text('" + "" + "')").first();
try {
  const buttons = await page.locator("header button").all();
  // Click the last button in the header row (avatar chip, per DOM order)
  await buttons[buttons.length - 1].click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/header-avatar-menu-open.png`, clip: { x: 0, y: 0, width: 1440, height: 260 } });
} catch (e) {
  console.log("avatar menu click failed:", e.message);
}

await browser.close();
console.log("DONE");
