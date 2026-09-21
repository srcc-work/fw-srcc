import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./class-check-session.json", "utf8"));
delete session.weak_password;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([
    { name: "learn-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
]);
const page = await context.newPage();
page.on("request", (req) => console.log("[req]", req.method(), req.url()));
page.on("response", (res) => console.log("[res]", res.status(), res.url()));
page.on("console", (msg) => console.log("[console]", msg.type(), msg.text()));
page.on("pageerror", (err) => console.log("[pageerror]", String(err)));

await page.goto("http://localhost:3108/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(8000);
await page.screenshot({ path: "class-debug.png" });
await browser.close();
