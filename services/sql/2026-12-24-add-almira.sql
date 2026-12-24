-- Almira (staff files, sharing, file requests), students' study plan, visitor book.
-- Only creates new tables: nothing existing is changed. Run once, before the new code is deployed:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <this file>
-- Use the same database user as the services: the tables belong to whoever runs this.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE public.almira_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.almira_items(id) ON DELETE CASCADE,
  kind text NOT NULL, name text NOT NULL, path text CONSTRAINT almira_items_path_unique UNIQUE, mime text,
  size integer NOT NULL DEFAULT 0, url text, note text, starred boolean NOT NULL DEFAULT false,
  expires_on date, reminded_for text, trashed_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX almira_items_owner_idx ON public.almira_items (owner_id, parent_id);
CREATE INDEX almira_items_parent_idx ON public.almira_items (parent_id);
CREATE TABLE public.almira_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.almira_items(id) ON DELETE CASCADE,
  target text NOT NULL,
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.batches(id) ON DELETE CASCADE,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX almira_shares_item_idx ON public.almira_shares (item_id);
CREATE INDEX almira_shares_user_idx ON public.almira_shares (user_id);
CREATE INDEX almira_shares_batch_idx ON public.almira_shares (batch_id);
CREATE TABLE public.almira_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asked_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL, note text, due_on date,
  item_id uuid REFERENCES public.almira_items(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'OPEN', created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX almira_requests_person_idx ON public.almira_requests (person_id, status);
CREATE TABLE public.study_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL, subject text, study_on date NOT NULL,
  target_minutes integer NOT NULL, spent_minutes integer NOT NULL DEFAULT 0,
  done_at timestamp, created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX study_tasks_student_idx ON public.study_tasks (student_id, study_on);
CREATE TABLE public.visitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL, phone text, purpose text NOT NULL, to_meet text, note text,
  arrived_at timestamp NOT NULL DEFAULT now(), left_at timestamp,
  recorded_by uuid REFERENCES public.users(id) ON DELETE SET NULL
);
CREATE INDEX visitors_arrived_idx ON public.visitors (arrived_at);

-- Keeps Supabase's public key out; the services own the tables and are not affected.
ALTER TABLE public.almira_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.almira_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.almira_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
COMMIT;
