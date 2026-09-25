import { createClient } from '@supabase/supabase-js';
import { db } from '../shared/db';
import { classRecordings, classes } from '../shared/schema';
import { eq } from 'drizzle-orm';

const supabaseUrl = process.env.SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const BUCKET = 'srcc-assets';

// Tiny valid MP4 (a few frames, black, silent) - enough for <video> to load
// metadata and show a player UI, not a real classroom capture.
const TINY_MP4_BASE64 =
  'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQAAAt1tZGF0AAACrQYF//+p3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE2NCAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjIgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwAAA==';

async function main() {
  const storage = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } }).storage.from(BUCKET);
  const buf = Buffer.from(TINY_MP4_BASE64, 'base64');

  const targets = [
    { classId: '84e46d0e-7ce1-4d40-ad9d-9866b0b753d9', label: 'econ-unblocked' },
    { classId: '9f003fe9-f4c6-45fa-a448-fe5f433d1684', label: 'accounts-blocked' },
  ];

  for (const t of targets) {
    const path = `recordings/qa-test-${t.label}-${Date.now()}.mp4`;
    const { error: upErr } = await storage.upload(path, buf, { contentType: 'video/mp4' });
    if (upErr) { console.error('upload failed', t.label, upErr); continue; }

    await db.insert(classRecordings).values({
      classId: t.classId,
      egressId: `qa-test-${t.label}-${Date.now()}`,
      identity: 'composite',
      type: 'COMPOSITE',
      trackType: 'screen',
      url: path,
      startedAt: Date.now() - 60000,
      actualStartedAt: Date.now() - 60000,
      endedAt: Date.now(),
    });

    await db.update(classes).set({ recordingUrl: `/recordings/${t.classId}` }).where(eq(classes.id, t.classId));

    console.log('inserted recording for', t.label, path);
  }
  process.exit(0);
}
main();
