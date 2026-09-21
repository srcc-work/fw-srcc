import { loadSession, newCtx, bodyText } from "./lib-helpers.mjs";

const session = loadSession("./student-session.json");
const { browser, page } = await newCtx(3108, "learn-at", session);

await page.goTo("/certificates", 10000);
let t = await bodyText(page);
console.log("CERT_ERRORS:", page.errors);
console.log("HAS_CERT_TITLE:", t.includes("QA Test Certificate"));
const idx = t.indexOf("QA Test Certificate");
console.log("CERT_SNIPPET:", idx >= 0 ? t.slice(idx - 50, idx + 200) : "NOT FOUND: " + t.slice(0, 400));

await page.goTo("/library", 10000);
t = await bodyText(page);
console.log("LIB_ERRORS:", page.errors);
console.log("HAS_ISSUED_STATUS:", t.includes("ISSUED") || t.includes("Issued"));
console.log("HAS_DUE_DATE:", t.includes("Sep 28") || t.includes("28 Sep") || t.includes("2026-09-28"));
console.log("LIB_SNIPPET:", t.slice(0, 700));
await browser.close();
