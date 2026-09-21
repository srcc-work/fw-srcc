import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("console", (msg) => { if (msg.type() === "error") errors.push(`[console] ${msg.text()}`); });
page.on("pageerror", (err) => errors.push(`[pageerror] ${String(err)}`));

async function shot(name, opts = {}) {
    await page.waitForTimeout(opts.wait ?? 500);
    await page.screenshot({ path: `login-${name}.png`, fullPage: opts.fullPage ?? false });
}

await page.goto("http://localhost:3106/", { waitUntil: "domcontentloaded" });
await shot("student-tab", { wait: 1000 });

await page.getByRole("button", { name: "Faculty" }).click();
await shot("faculty-tab");

await page.getByRole("button", { name: "Admin" }).click();
await shot("admin-tab");

// Back to student, try forgot password
await page.getByRole("button", { name: "Student" }).click();
await page.getByRole("button", { name: "Forgot password?" }).click();
await shot("forgot-password");

await page.fill('input[name="email"]', "qa-nonexistent@example.com");
await page.getByRole("button", { name: "Send reset link" }).click();
await shot("forgot-password-sent", { wait: 1500 });

// Back to login, try bad credentials to see error state
await page.getByRole("button", { name: "Back to login" }).click();
await page.fill('input[name="email"]', "qa-nonexistent@example.com");
await page.fill('input[name="password"]', "wrongpassword123");
await page.getByRole("button", { name: "Sign in" }).click();
await shot("login-error", { wait: 2000 });

// Reset-password page without a token (link-less visit)
await page.goto("http://localhost:3106/auth/reset-password", { waitUntil: "domcontentloaded" });
await shot("reset-password-no-token", { wait: 1500 });

console.log("CONSOLE_ERRORS:", JSON.stringify(errors, null, 2));
await browser.close();
