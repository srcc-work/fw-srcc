import { readFileSync } from "fs";
const session = JSON.parse(readFileSync("admin-session.json", "utf8"));
const res = await fetch("http://localhost:3101/admin/roll-call", {
  headers: { authorization: `Bearer ${session.access_token}` },
});
console.log(res.status);
console.log(await res.text());
