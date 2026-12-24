-- Stops the public Supabase key from reading or changing the tables directly.
-- The services connect as the tables' owner, which these rules do not affect.
-- Tables of the other app (drift_*) are left alone. Safe to run again.
-- To undo for one table: ALTER TABLE public.<name> DISABLE ROW LEVEL SECURITY;
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE 'drift\_%' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
COMMIT;
