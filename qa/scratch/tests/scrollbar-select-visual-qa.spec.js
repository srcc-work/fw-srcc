// @ts-check
// Visual QA for two never-screenshot-verified fix batches (2026-09-22):
//   1. Scrollbar-through-fixed-subnav + phantom document scrollbar fixes
//      (commits 3d908b4, 4a1747e) - html/body overflow:hidden, main uses
//      mt-[104px]+h-[calc(100vh-104px)] instead of flex-1+pt-[104px].
//   2. TailGrid Select swap in teach/class (commit d448373) - real
//      react-aria Select/ListBox instead of native <select>.
// Runs against prod (https://*-srcclms.vercel.app) per qa/scratch's own
// prod-QA convention (see project_prod_qa_tooling_notes memory) - avoids the
// local-dev docker-container-conflict + multi-service-at-once problems.
const { test, expect } = require("@playwright/test");
const { readFileSync } = require("fs");
const path = require("path");

function loadSession(file) {
  const s = JSON.parse(readFileSync(path.join(__dirname, "..", file), "utf8"));
  delete s.weak_password;
  return s;
}

async function seedAuth(context, baseUrl, cookieName, session) {
  await context.addCookies([
    {
      name: cookieName,
      value: encodeURIComponent(JSON.stringify(session)),
      domain: new URL(baseUrl).hostname,
      path: "/",
      secure: true,
    },
  ]);
}

test.describe("Scrollbar containment fixes (3d908b4, 4a1747e)", () => {
  test("admin: no phantom document-level scroll, main is sole scroll owner", async ({ page, context }) => {
    await seedAuth(context, "https://admin-srcclms.vercel.app", "admin-at", loadSession("admin-session.json"));
    await page.goto("https://admin-srcclms.vercel.app/batches", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4000);

    const overflow = await page.evaluate(() => ({
      htmlOverflow: getComputedStyle(document.documentElement).overflow,
      bodyOverflow: getComputedStyle(document.body).overflow,
      htmlScrollHeight: document.documentElement.scrollHeight,
      htmlClientHeight: document.documentElement.clientHeight,
    }));
    expect(overflow.htmlOverflow).toBe("hidden");
    expect(overflow.bodyOverflow).toBe("hidden");
    // Document itself must not be the thing scrolling - scrollHeight should
    // equal clientHeight (no overflow at the html/body level).
    expect(overflow.htmlScrollHeight).toBeLessThanOrEqual(overflow.htmlClientHeight + 2);

    await page.screenshot({ path: path.join(__dirname, "..", "screenshots", "admin-batches-scrollbar-fix.png"), fullPage: false });
  });

  test("teach: fixed header region has no scrollbar bleed-through", async ({ page, context }) => {
    await seedAuth(context, "https://teach-srcclms.vercel.app", "host-at", loadSession("teacher2-fresh-session.json"));
    await page.goto("https://teach-srcclms.vercel.app/schedule", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4000);

    const layout = await page.evaluate(() => {
      const main = document.querySelector("main");
      const htmlOverflow = getComputedStyle(document.documentElement).overflow;
      const bodyOverflow = getComputedStyle(document.body).overflow;
      const mainRect = main?.getBoundingClientRect();
      return { htmlOverflow, bodyOverflow, mainTop: mainRect?.top };
    });
    expect(layout.htmlOverflow).toBe("hidden");
    expect(layout.bodyOverflow).toBe("hidden");
    // main's box must start below the fixed header (~104px), not at 0 -
    // otherwise its own scrollbar would run behind the header again.
    expect(layout.mainTop).toBeGreaterThan(90);

    await page.screenshot({ path: path.join(__dirname, "..", "screenshots", "teach-schedule-scrollbar-fix.png"), fullPage: false });
  });

  test("class: fixed header region has no scrollbar bleed-through", async ({ page, context }) => {
    await seedAuth(context, "https://class-srcclms.vercel.app", "learn-at", loadSession("student-fresh-session.json"));
    await page.goto("https://class-srcclms.vercel.app/schedule", { waitUntil: "domcontentloaded" });
    await page.locator("main").first().waitFor({ state: "attached", timeout: 20000 });
    await page.waitForTimeout(2000);

    const layout = await page.evaluate(() => {
      const main = document.querySelector("main");
      const htmlOverflow = getComputedStyle(document.documentElement).overflow;
      const bodyOverflow = getComputedStyle(document.body).overflow;
      const mainRect = main?.getBoundingClientRect();
      return { htmlOverflow, bodyOverflow, mainTop: mainRect?.top, href: location.href };
    });
    expect(layout.htmlOverflow).toBe("hidden");
    expect(layout.bodyOverflow).toBe("hidden");
    expect(layout.mainTop).toBeGreaterThan(90);

    await page.screenshot({ path: path.join(__dirname, "..", "screenshots", "class-schedule-scrollbar-fix.png"), fullPage: false });
  });
});

test.describe("TailGrid Select swap (d448373)", () => {
  test("teach: batches page Subject/Grade filters render as real TailGrid Select (react-aria), not native <select>", async ({ page, context }) => {
    await seedAuth(context, "https://teach-srcclms.vercel.app", "host-at", loadSession("teacher2-fresh-session.json"));
    await page.goto("https://teach-srcclms.vercel.app/batches", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4000);

    // A real native <select> would render as a `select` element; TailGrid's
    // Select renders a button trigger (react-aria Button) + popover ListBox,
    // no native <select> at all for this control.
    const nativeSelectCount = await page.locator("select").count();
    expect(nativeSelectCount).toBe(0);

    const trigger = page.getByRole("button", { name: /subject: all/i });
    await expect(trigger.first()).toBeVisible({ timeout: 10000 });
    await trigger.first().click();
    await page.waitForTimeout(500);
    // TailGrid's ListBox popover should now be open with option items.
    const listbox = page.getByRole("listbox");
    await expect(listbox).toBeVisible({ timeout: 5000 });

    await page.screenshot({ path: path.join(__dirname, "..", "screenshots", "teach-batches-select-open.png"), fullPage: false });
  });

  test("class: batches page Subject/Grade filters render as real TailGrid Select", async ({ page, context }) => {
    await seedAuth(context, "https://class-srcclms.vercel.app", "learn-at", loadSession("student-fresh-session.json"));
    await page.goto("https://class-srcclms.vercel.app/batches", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4000);

    // Guard against a false pass: an expired/invalid session redirects to
    // /login, which also happens to have zero native <select>s.
    expect(page.url()).not.toContain("/login");

    const nativeSelectCount = await page.locator("select").count();
    expect(nativeSelectCount).toBe(0);

    await page.screenshot({ path: path.join(__dirname, "..", "screenshots", "class-batches-select.png"), fullPage: false });
  });
});
