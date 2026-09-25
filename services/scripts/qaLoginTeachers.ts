import { writeFileSync } from 'fs';
import path from 'path';

const supabaseUrl = process.env.SUPABASE_URL!;
const anonKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_8agIKw666R5_dYEly9d84Q_9Xn1Xtrs';

const ACCOUNTS = [
  { email: 'teacher2@srcc.example', out: 'teacher2-fresh-session.json' },
  { email: '0x0is1@protonmail.com', out: 'teacher-accounts-fresh-session.json' },
];
const QA_PASSWORD = 'QaTest12345!';

async function main() {
  for (const acc of ACCOUNTS) {
    const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anonKey },
      body: JSON.stringify({ email: acc.email, password: QA_PASSWORD }),
    });
    const json = await res.json();
    if (!res.ok) { console.error(acc.email, res.status, json); continue; }
    const outPath = path.join(__dirname, '..', '..', 'qa', 'scratch', acc.out);
    writeFileSync(outPath, JSON.stringify(json, null, 2));
    console.log('wrote', outPath);
  }
}
main();
