// Copies the face library and the three models it needs into public/, so face
// attendance runs in the browser and never loads from another website.
import { cpSync, mkdirSync } from "node:fs";
const from = "node_modules/@vladmandic/human", to = "public/face-models";
mkdirSync(to, { recursive: true });
cpSync(`${from}/dist/human.esm.js`, `${to}/human.esm.js`);
for (const m of ["blazeface", "facemesh", "faceres"]) for (const ext of ["json", "bin"]) cpSync(`${from}/models/${m}.${ext}`, `${to}/${m}.${ext}`);
