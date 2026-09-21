import { chromium } from "playwright";
import { readFileSync } from "fs";

const session = JSON.parse(readFileSync("admin-session.json", "utf-8"));

const browser = await chromium.launch();
const context = await browser.newContext();
await context.addCookies([
    {
        name: "admin-at",
        value: encodeURIComponent(JSON.stringify(session)),
        domain: "localhost",
        path: "/",
    },
]);
const page = await context.newPage();

await page.goto("http://localhost:3109/reports", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(7000);

const bodyText = await page.textContent("body");
console.log("--- Reports page contains 'Performance by Batch':", bodyText.includes("Performance by Batch"));
console.log("--- contains '84%':", bodyText.includes("84%"));
console.log("--- contains '92%':", bodyText.includes("92%"));
console.log("--- contains '25%':", bodyText.includes("25%"));
console.log("--- contains 'Exams Authored' stat:", bodyText.includes("Exams Authored"));
console.log("--- contains exam count '6':", /Exams Authored[\s\S]{0,50}6/.test(bodyText));

await page.screenshot({ path: "admin-reports.png", fullPage: true });

await browser.close();
console.log("done");
