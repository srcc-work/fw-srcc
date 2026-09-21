import "./dns-override.mjs";
import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("student-session.json", "utf8"));
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  proxy: { server: "http://127.0.0.1:8899", bypass: "localhost,127.0.0.1" },
});
await context.addCookies([
  { name: "learn-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
]);
const page = await context.newPage();
page.on("requestfailed", (r) => console.log("[FAILED]", r.url(), r.failure()?.errorText));
page.on("response", (r) => console.log("[RESP]", r.status(), r.url()));
try {
  await page.goto("http://localhost:3108/assignments", { waitUntil: "domcontentloaded", timeout: 15000 });
} catch (e) {
  console.log("[GOTO ERROR]", e.message);
}
console.log("final url:", page.url());
await browser.close();
