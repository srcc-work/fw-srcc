import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("./student-session.json", "utf-8"));
console.log("student uid:", session.user.id);

const browser = await chromium.launch();
const context = await browser.newContext();
await context.addCookies([
  { name: "learn-at", value: encodeURIComponent(JSON.stringify(session)), url: "http://localhost:3108" },
]);
const page = await context.newPage();
page.on("response", async (r) => {
  if (r.url().includes("/topics")) {
    try {
      const body = await r.json();
      console.log("[topics body]", r.url(), JSON.stringify(body));
    } catch (e) {}
  }
});

await page.goto("http://localhost:3108/courses", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(9000);

// Switch batch picker to the Business Studies batch (7dadf81d...), which has the topics
const select = page.locator("select");
await select.selectOption("7dadf81d-1284-45c7-b150-ca56de4f95dc");
await page.waitForTimeout(2000);

await page.screenshot({ path: "./student-course-plans.png", fullPage: true });

const bodyText = await page.locator("body").innerText();
console.log("has Chapter 1:", bodyText.includes("Chapter 1: Nature of Business"));
console.log("has Chapter 2:", bodyText.includes("Chapter 2: Forms of Business Organisation"));

// check the checkbox/checked state near Chapter 1 vs Chapter 2
const ch1Row = page.locator("text=Chapter 1: Nature of Business").first();
const ch2Row = page.locator("text=Chapter 2: Forms of Business Organisation").first();
console.log("ch1 visible:", await ch1Row.isVisible().catch(() => false));
console.log("ch2 visible:", await ch2Row.isVisible().catch(() => false));

await browser.close();
