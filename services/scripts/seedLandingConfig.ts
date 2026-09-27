// Seeds the admin-editable landing CONFIG rows (form copy + option lists,
// nav/footer, per-page SEO, per-page block layout) from the single source of
// truth in the landing frontend, so the built-in fallback and the DB start
// identical. Idempotent and non-destructive: onConflictDoNothing on
// (page, sectionKey), so re-running never overwrites an admin's edits.
//
//   cd services && bun run scripts/seedLandingConfig.ts            (create missing)
//   cd services && bun run scripts/seedLandingConfig.ts --reset    (overwrite every seeded key with defaults - discards admin edits to them)
import { db } from '../shared/db';
import { and, eq } from 'drizzle-orm';
import { landingSections } from '../shared/schema';
import { CONFIG_SEEDS } from '../../frontends/landing/src/lib/pageConfig';

async function main() {
  const reset = process.argv.includes('--reset');
  let created = 0;
  for (const [page, sectionKey, payload] of CONFIG_SEEDS) {
    const res = await db
      .insert(landingSections)
      .values({ page, sectionKey, isVisible: true, sortOrder: 0, payload: payload as any })
      .onConflictDoNothing()
      .returning({ id: landingSections.id });
    if (reset && res.length === 0) {
      await db.update(landingSections).set({ payload: payload as any }).where(and(eq(landingSections.page, page), eq(landingSections.sectionKey, sectionKey)));
      created++;
      continue;
    }
    created += res.length;
  }
  console.log(`Config rows: ${created} ${reset ? 'written' : 'created'}, ${CONFIG_SEEDS.length - created} left as-is.`);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
