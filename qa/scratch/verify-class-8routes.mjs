import "./dns-override.mjs";
import { newCtx, loadSession, bodyText } from "./lib-helpers.mjs";
import { mkdirSync } from "fs";

const session = loadSession("student-session.json");
const OUT = "../screenshots/class";
mkdirSync(OUT, { recursive: true });

const routes = [
  ["assignments", "assignments"],
  ["fees", "fees"],
  ["library", "library"],
  ["certificates", "certificates"],
  ["referral", "referral"],
  ["feedback", "feedback"],
  ["courses", "courses"],
  ["performance", "performance"],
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

await browser.close();
console.log("DONE");
