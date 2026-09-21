import "./dns-override.mjs";
import { chromium } from "playwright";

const loginRes = await fetch("https://kzuvsgxqanawydghfqqp.supabase.co/auth/v1/token?grant_type=password", {
    method: "POST",
    headers: { apikey: "sb_publishable_8agIKw666R5_dYEly9d84Q_9Xn1Xtrs", "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin@srcc.example", password: "QaTest#2026Admin" }),
});
const session = await loginRes.json();
const newName = "SRCC Admin QA " + Date.now().toString().slice(-4);

const browser = await chromium.launch();
const context = await browser.newContext();
await context.addCookies([
    { name: "admin-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
]);
const page = await context.newPage();

await page.goto("http://localhost:3109/profile", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);

console.log("nav-reachable, page loaded at:", page.url());

const nameInput = page.locator('input[type="text"]').first();
await nameInput.fill("");
await nameInput.fill(newName);
await page.getByRole("button", { name: "Save changes" }).click();
await page.waitForTimeout(3000);

const bodyAfterSave = await page.textContent("body");
console.log("shows new name right after save:", bodyAfterSave.includes(newName));

await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(5000);
const bodyAfterReload = await page.textContent("body");
console.log("persists after full reload:", bodyAfterReload.includes(newName));

await page.screenshot({ path: "admin-profile.png", fullPage: true });
await browser.close();
console.log("done");
