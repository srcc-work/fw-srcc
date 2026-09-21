import { readFileSync } from "fs";
const session = JSON.parse(readFileSync("admin-session.json", "utf8"));
const res = await fetch("http://localhost:3101/teacher/exams", {
  headers: { authorization: `Bearer ${session.access_token}` },
});
console.log(res.status);
const body = await res.json();
console.log(JSON.stringify(body, null, 2).slice(0, 800));
