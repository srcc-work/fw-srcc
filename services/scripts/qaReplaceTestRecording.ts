import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { db } from '../shared/db';
import { classRecordings } from '../shared/schema';
import { eq } from 'drizzle-orm';

const supabaseUrl = process.env.SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const BUCKET = 'srcc-assets';

async function main() {
  const storage = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } }).storage.from(BUCKET);
  const buf = readFileSync('C:/Users/surya/AppData/Local/Temp/qa-test.mp4');

  const targets = [
    { classId: '84e46d0e-7ce1-4d40-ad9d-9866b0b753d9', label: 'econ-unblocked' },
    { classId: '9f003fe9-f4c6-45fa-a448-fe5f433d1684', label: 'accounts-blocked' },
  ];

  for (const t of targets) {
    const path = `recordings/qa-test-real-${t.label}-${Date.now()}.mp4`;
    const { error: upErr } = await storage.upload(path, buf, { contentType: 'video/mp4' });
    if (upErr) { console.error('upload failed', t.label, upErr); continue; }
    await db.update(classRecordings).set({ url: path }).where(eq(classRecordings.classId, t.classId));
    console.log('replaced recording url for', t.label, path);
  }
  process.exit(0);
}
main();
