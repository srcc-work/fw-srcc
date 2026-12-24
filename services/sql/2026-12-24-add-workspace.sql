-- Enquiries, staff, expenses, calendar, notices, tasks and ideas.
-- Only creates new tables: nothing existing is changed. Run once, before the new code is deployed:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <this file>
-- Use the same database user as the services: the tables belong to whoever runs this.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL, phone text, email text, grade text, interest text,
  source text NOT NULL, stage text NOT NULL DEFAULT 'NEW',
  owner_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  follow_up_on date, lost_reason text,
  contact_submission_id uuid UNIQUE REFERENCES public.contact_submissions(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX leads_stage_idx ON public.leads (stage, created_at);
CREATE INDEX leads_follow_up_idx ON public.leads (follow_up_on);
CREATE TABLE public.lead_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  body text NOT NULL, author_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX lead_notes_lead_idx ON public.lead_notes (lead_id);
CREATE TABLE public.staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL, job_title text NOT NULL, department text, phone text, email text,
  joined_on date, left_on date, monthly_salary integer, notes text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  spent_on date NOT NULL, category text NOT NULL, description text NOT NULL, amount integer NOT NULL,
  payment_mode text NOT NULL, paid_to text, reference text,
  recorded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX expenses_spent_on_idx ON public.expenses (spent_on);
CREATE TABLE public.calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, kind text NOT NULL, start_date date NOT NULL, end_date date NOT NULL,
  audience text NOT NULL DEFAULT 'ALL', details text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX calendar_events_start_idx ON public.calendar_events (start_date);
CREATE TABLE public.notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, body text NOT NULL, audience text NOT NULL DEFAULT 'ALL',
  pinned boolean NOT NULL DEFAULT false, expires_on date,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE public.office_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, details text, status text NOT NULL DEFAULT 'TODO', priority text NOT NULL DEFAULT 'NORMAL',
  due_on date, assignee_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  completed_at timestamp, created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX office_tasks_assignee_idx ON public.office_tasks (assignee_id, status);
CREATE TABLE public.ideas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, details text, area text NOT NULL, status text NOT NULL DEFAULT 'NEW',
  reply text, target_month text, release_note text, released_at timestamp,
  author_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX ideas_status_idx ON public.ideas (status);
CREATE TABLE public.idea_votes (
  idea_id uuid NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamp NOT NULL DEFAULT now(), PRIMARY KEY (idea_id, user_id)
);

-- Supabase's public key must not read these directly; the services connect as the owner.
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idea_votes ENABLE ROW LEVEL SECURITY;
COMMIT;

-- Website messages already read by the office become enquiries marked "Contacted".
-- Unread ones are picked up by the app the first time the Enquiries page or dashboard is opened.
BEGIN;
WITH moved AS (
  INSERT INTO public.leads (full_name, phone, email, interest, source, stage, contact_submission_id, created_at, updated_at)
  SELECT name, NULLIF(phone, ''), NULLIF(email, ''), subject, 'WEBSITE', 'CONTACTED', id, created_at, created_at
  FROM public.contact_submissions WHERE status = 'READ'
  ON CONFLICT (contact_submission_id) DO NOTHING RETURNING id, contact_submission_id
)
INSERT INTO public.lead_notes (lead_id, body, created_at)
SELECT m.id, c.message || coalesce((SELECT E'\n' || string_agg(key || ': ' || value, E'\n') FROM jsonb_each_text(c.extra_answers)), ''), c.created_at FROM moved m JOIN public.contact_submissions c ON c.id = m.contact_submission_id;
COMMIT;
