// @ts-check
// Full fee/EMI student journey against LOCAL backend services (gateway on
// :3101 -> scheduling:3112/chat:3113/recording:3115/auth:3111, class app dev
// server on :3108) - not prod. Session cookie pre-seeded (login app skipped
// per CLAUDE.md QA methodology). Drives a REAL Razorpay test-mode Checkout.js
// payment through the hosted iframe with Razorpay's published test card, not
// a mocked/faked payment.
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

function loadSession(file) {
    const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
    delete s.weak_password;
    return s;
}

const BASE_URL = "http://localhost:3108";

test.use({
    proxy: { server: "http://127.0.0.1:8899", bypass: "localhost,127.0.0.1" },
});

test.beforeEach(async ({ context }) => {
    const session = loadSession("student-session.json");
    await context.addCookies([
        { name: "learn-at", value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" },
    ]);
});

async function payWithRazorpayTestCard(page) {
    // Razorpay Checkout opens in an iframe overlay. Order creation
    // (scheduling-service -> real Razorpay Orders API) measured at ~24s in
    // this environment, so the iframe can take a while to appear - not a bug.
    // This merchant's checkout config gates on a "Contact details" (mobile
    // number) screen before payment method selection - observed live via
    // screenshot, not assumed - so the flow is: mobile number -> Continue ->
    // Cards tab -> card fields -> Pay -> optional OTP.
    // The checkout iframe has no `name` attribute (confirmed via
    // page.frames() enumeration - its name() is empty string) - match by src
    // instead, which is the real Razorpay checkout URL.
    const rzFrame = page.frameLocator("iframe[src*='razorpay.com/v1/checkout']").first();

    // The "Contact details" modal (Razorpay Magic Checkout upsell) sits on
    // top of an already-rendered Payment Options screen (confirmed via
    // screenshot - Cards/UPI/EMI list visible behind the modal). Its close
    // (X) button has no stable selector (plain SVG icon, no aria-label/
    // data-testid/text) and a `force: true` click on the covered Cards item
    // just dispatches the click at that screen position, which the browser
    // still routes to the topmost element (the modal's backdrop) regardless
    // of Playwright's actionability bypass - so `force` doesn't help here.
    // Filling a valid mobile number + Continue is the one path confirmed
    // (via screenshot) to actually dismiss this modal and reveal Payment
    // Options underneath - do that instead of fighting the close button.
    // A repeating-digit number ("9999999999") is rejected client-side
    // ("Please enter a valid mobile number") - same rejection this project's
    // Payment Links API test hit earlier (see prod-qa-tooling-notes memory).
    // Use a realistic-looking test number instead.
    // On a return visit (same browser storage as a prior successful payment
    // in this test run) Razorpay remembers the contact and skips straight to
    // Payment Options - the mobile field/Continue button never render at
    // all. Race the mobile field against the Cards tab instead of assuming
    // the contact step always happens.
    const mobileField = rzFrame.getByPlaceholder(/mobile number/i).first();
    const cardsTabEarly = rzFrame.getByText(/^Cards$/i).first();
    await Promise.race([
        mobileField.waitFor({ timeout: 40000 }).catch(() => {}),
        cardsTabEarly.waitFor({ timeout: 40000 }).catch(() => {}),
    ]);
    if (await mobileField.isVisible().catch(() => false)) {
        await mobileField.fill("9123456780");
        await rzFrame.getByRole("button", { name: /continue/i }).first().click();
        await mobileField.waitFor({ state: "hidden", timeout: 15000 }).catch(() => {});
    }

    await rzFrame.getByText(/^Cards$/i).first().click();

    const cardNumberField = rzFrame.locator("#card_number, input[name='card[number]'], input[id*='card-number']").first();
    await cardNumberField.waitFor({ timeout: 15000 });
    await cardNumberField.fill("4111111111111111");

    const expiryField = rzFrame.locator("#card_expiry, input[name='card[expiry]']").first();
    if (await expiryField.count()) await expiryField.fill("12/30");

    const cvvField = rzFrame.locator("#card_cvv, input[name='card[cvv]']").first();
    if (await cvvField.count()) await cvvField.fill("123");

    const nameField = rzFrame.locator("#card_name, input[name='card[name]']").first();
    if (await nameField.count()) await nameField.fill("QA Test Student");

    const payButton = rzFrame.getByRole("button", { name: /pay/i }).first();
    await payButton.click();

    // Test-mode may show a card-OTP/3DS step - auto-continue if present.
    const otpField = rzFrame.locator("#otp, input[name='otp']").first();
    if (await otpField.count().catch(() => 0)) {
        await otpField.fill("1111").catch(() => {});
        const submitOtp = rzFrame.getByRole("button", { name: /submit|continue/i }).first();
        if (await submitOtp.count()) await submitOtp.click().catch(() => {});
    }
}

test("Student can pay a single EMI installment via real Razorpay checkout", async ({ page }) => {
    await page.goto(`${BASE_URL}/fees`, { waitUntil: "domcontentloaded" });

    // Installment #1 row, "Pay Now" button. SWR fetch + gateway hop can be
    // slow under concurrent QA load - wait generously rather than a fixed sleep.
    const installmentRow = page.locator("text=/#1/").first();
    await expect(installmentRow).toBeVisible({ timeout: 30000 });

    const payNowBtn = page.getByRole("button", { name: /pay now/i }).first();
    await expect(payNowBtn).toBeVisible();
    await payNowBtn.click();

    await payWithRazorpayTestCard(page);

    // Give the verify round-trip + SWR revalidation time to land.
    await page.waitForTimeout(6000);
    await expect(page.getByText(/payment was received/i)).toBeVisible({ timeout: 15000 });
});
