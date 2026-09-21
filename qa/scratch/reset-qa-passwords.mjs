import "./dns-override.mjs";
import { readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync("../../services/.env.local", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const SUPABASE_URL = env.SUPABASE_URL;
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const NEW_PW = "QaTest#2026Admin";

const accounts = ["admin@srcc.example", "student@srcc.example", "teacher1@srcc.example", "teacher2@srcc.example"];

for (const email of accounts) {
  const listRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(email)}`, {
    headers: { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY },
  });
  const list = await listRes.json();
  const u = (list.users || list)?.find?.((x) => x.email === email) || (list.users || [])[0];
  if (!u) { console.log("NOT FOUND", email); continue; }
  const upd = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${u.id}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ password: NEW_PW }),
  });
  console.log(email, u.id, upd.status);
}
