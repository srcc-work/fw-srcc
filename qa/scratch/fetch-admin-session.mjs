import "./dns-override.mjs";
import { writeFileSync } from "fs";
const res = await fetch("https://kzuvsgxqanawydghfqqp.supabase.co/auth/v1/token?grant_type=password", {
  method: "POST",
  headers: { apikey: "sb_publishable_8agIKw666R5_dYEly9d84Q_9Xn1Xtrs", "Content-Type": "application/json" },
  body: JSON.stringify({ email: "admin@srcc.example", password: "QaTest#2026Admin" }),
});
const session = await res.json();
if (!res.ok) { console.error(res.status, session); process.exit(1); }
writeFileSync("admin-session.json", JSON.stringify(session));
console.log("OK", session.user?.email);
