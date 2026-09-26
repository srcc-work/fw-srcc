// Shared helpers for small-items-*.spec.js (FAQ / certificates / resources QA).
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SHOTS = path.join(ROOT, "screenshots", "small-items");
const STATE_FILE = path.join(ROOT, "small-items-state.json");
const B = "http://localhost:3101";

const env = Object.fromEntries(
  fs.readFileSync(path.join(ROOT, "..", "..", "services", ".env.local"), "utf8")
    .split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }),
);

async function login(email, password) {
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const s = await r.json();
  if (!r.ok) throw new Error(`login ${email}: ${JSON.stringify(s)}`);
  delete s.weak_password;
  return s;
}

async function api(method, p, token, body) {
  const r = await fetch(B + p, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}

const readState = () => (fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) : {});
const writeState = (patch) => fs.writeFileSync(STATE_FILE, JSON.stringify({ ...readState(), ...patch }, null, 2));

const CREDS = {
  admin: ["admin@srcc.example", "QaTest#2026Admin"],
  teacher: ["teacher2@srcc.example", "QaTest12345!"],
  student: ["student@srcc.example", "QaTest#2026Student"],
};
const BATCH_ID = "bcc2252a-7ffc-4cd0-9126-88b4168b74a4"; // Achiever XI - A (Economics), student + teacher2 both in it

async function ctxWithCookie(browser, cookieName, session) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: cookieName, value: encodeURIComponent(JSON.stringify(session)), domain: "localhost", path: "/" }]);
  return ctx;
}

module.exports = { SHOTS, env, login, api, readState, writeState, CREDS, BATCH_ID, ctxWithCookie };
