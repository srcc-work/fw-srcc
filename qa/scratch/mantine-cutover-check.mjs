import { chromium } from "playwright";

const TARGETS = [
    { name: "admin", url: "http://localhost:3109" },
    { name: "teach", url: "http://localhost:3107" },
    { name: "class", url: "http://localhost:3108" },
    { name: "login", url: "http://localhost:3106" },
];

const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Users/surya/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe",
});
const results = {};

for (const t of TARGETS) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("pageerror", (err) => errors.push(String(err)));

    await page.goto(t.url, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${t.name}-light.png` });

    // Toggle dark mode via localStorage + reload (mirrors what the real
    // ThemeToggle button does under the hood) to exercise the new
    // ColorSchemeProvider/init-script path without needing a logged-in
    // session to find the toggle button in the UI.
    await page.evaluate(() => window.localStorage.setItem("color-scheme", "dark"));
    await page.reload({ waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(500);
    const hasDarkClass = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    await page.screenshot({ path: `${t.name}-dark.png` });

    results[t.name] = { errors, hasDarkClass, title: await page.title() };
    await page.close();
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
