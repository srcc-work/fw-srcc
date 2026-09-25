import { newProdCtx, loadSession } from "./prod-lib.mjs";
const session = loadSession("admin-session.json");
const { browser, page } = await newProdCtx("https://admin-srcclms.vercel.app", "admin-at", session);

await page.goTo("/career-applications");
await page.screenshot({ path: "../screenshots/prod/admin-career-applications.png", fullPage: true });

const createBtn = page.getByRole("button", { name: /create application/i });
const btnCount = await createBtn.count();
console.log("Create Application button found:", btnCount > 0);

if (btnCount > 0) {
  await createBtn.first().click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "../screenshots/prod/admin-career-applications-modal.png", fullPage: true });

  const bodyText = (await page.textContent("body")) || "";
  console.log("Modal has WhatsApp text:", /whatsapp/i.test(bodyText));

  // Fill minimal required fields and submit
  const fullName = page.getByPlaceholder(/candidate's full name/i);
  const email = page.getByPlaceholder(/candidate@example\.com/i);
  const qualification = page.getByPlaceholder(/M\.Com, B\.Ed/i);

  try {
    await fullName.first().fill("QA Prod Test Applicant");
    await email.first().fill(`qa-prod-${Date.now()}@example.com`);
    await qualification.first().fill("M.Com, B.Ed (QA)");
    await page.waitForTimeout(300);
    await page.screenshot({ path: "../screenshots/prod/admin-career-applications-modal-filled.png", fullPage: true });

    const submitBtn = page.getByRole("button", { name: /create|submit|save/i }).last();
    await submitBtn.click();
    await page.waitForTimeout(2000);
    await page.screenshot({ path: "../screenshots/prod/admin-career-applications-after-submit.png", fullPage: true });
  } catch (e) {
    console.log("fill/submit step error:", String(e).slice(0, 300));
  }
}

console.log("page errors:", JSON.stringify(page.errors));
console.log("final url:", page.url());
await browser.close();
