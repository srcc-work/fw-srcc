import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('FATAL: DATABASE_URL environment variable is missing on startup.');
}

// As of 2026-08-24, DATABASE_URL points directly at our own RDS Postgres
// instance (same VPC/AZ as this container's EC2 host) instead of Supabase's
// transaction-mode pooler. A direct connection supports prepared statements
// fine and isn't a shared multiplexed pool, so `prepare: false` and the old
// max:3-per-service ceiling (needed only because Supabase's small pooler pool
// was shared across all five services at max×5) no longer apply.
//
// `max` is still PER SERVICE, and all five services run in one container
// importing this module, so real load on RDS is max × 5. RDS's own
// max_connections on a db.t4g.micro is ~112; default 8 × 5 services = 40,
// leaving headroom for Performance Insights, psql, and future service growth.
// connect_timeout/idle_timeout keep the same fail-fast-rather-than-hang
// behavior as before, now against RDS instead of the pooler.
//
// RDS's default parameter group has rds.force_ssl=1, so the server rejects
// any plaintext connection outright ("no encryption" auth error) - ssl must
// be requested explicitly, postgres.js does not infer it from the URL.
const queryClient = postgres(databaseUrl, {
  max: Number(process.env.DB_POOL_MAX ?? 8),
  idle_timeout: 20,
  connect_timeout: 10,
  ssl: 'require',
  // Supabase's transaction-mode pooler (port 6543) multiplexes clients over
  // shared backends, so postgres.js's per-connection prepared statements
  // misfire and a transaction's INSERT can return success without persisting
  // (reproduced 2026-09-25: ~1 in 3 writes lost with prepare on, 0 of 8 with it
  // off). Direct/session connections keep prepared statements.
  prepare: !/:6543\b/.test(databaseUrl),
});
export const db = drizzle(queryClient, { schema });
