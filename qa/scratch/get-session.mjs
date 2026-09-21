import "./dns-override.mjs";
import { writeFileSync, readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync("../../services/.env.local", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    })
);

const [, , email, outFile] = process.argv;
const res = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password: "QaTest#2026Admin" }),
});
const session = await res.json();
if (!res.ok) { console.error(res.status, session); process.exit(1); }
writeFileSync(outFile, JSON.stringify(session));
console.log("OK", session.user?.email);
