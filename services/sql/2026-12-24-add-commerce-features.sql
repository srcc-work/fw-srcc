-- Adds what this release needs. Only creates: nothing is dropped, renamed or rewritten.
-- Do not use `drizzle-kit push` on the shared database: it also holds another app's
-- drift_* tables and push would drop them. Run once with:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <this file>
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TYPE public.referral_reward_status AS ENUM ('NONE', 'PENDING', 'EARNED', 'APPLIED');
CREATE TYPE public.teacher_leave_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
ALTER TYPE public.teacher_pay_type ADD VALUE 'PERCENTAGE';
ALTER TYPE public.teacher_pay_type ADD VALUE 'SESSION';
CREATE TYPE public.teaching_plan_scope AS ENUM ('YEARLY', 'MONTHLY', 'WEEKLY', 'DAILY');
CREATE TYPE public.teaching_plan_status AS ENUM ('PLANNED', 'IN_PROGRESS', 'DONE');

CREATE TABLE public.academic_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    is_current boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.class_adjustments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    class_id uuid NOT NULL,
    leave_id uuid,
    kind text NOT NULL,
    original_teacher_id uuid,
    substitute_teacher_id uuid,
    previous_start timestamp without time zone NOT NULL,
    new_start timestamp without time zone NOT NULL,
    created_by uuid,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.email_preferences (
    user_id uuid NOT NULL,
    choices jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.face_profiles (
    student_id uuid NOT NULL,
    encrypted_templates text NOT NULL,
    consent_name text NOT NULL,
    consent_relation text NOT NULL,
    consent_at timestamp without time zone DEFAULT now() NOT NULL,
    recorded_by uuid
);
CREATE TABLE public.fee_credit_applications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    credit_id uuid NOT NULL,
    fee_plan_id uuid NOT NULL,
    installment_id uuid,
    amount integer NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.fee_credits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    student_id uuid NOT NULL,
    amount integer NOT NULL,
    remaining integer NOT NULL,
    source text NOT NULL,
    reason text NOT NULL,
    referral_id uuid,
    created_by uuid,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.office_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    seq integer NOT NULL,
    kind text NOT NULL,
    person_id uuid,
    person_name text NOT NULL,
    content jsonb NOT NULL,
    issued_by uuid,
    issued_at timestamp without time zone DEFAULT now() NOT NULL,
    cancelled_at timestamp without time zone,
    cancel_reason text
);
CREATE SEQUENCE public.office_documents_seq_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.office_documents_seq_seq OWNED BY public.office_documents.seq;
CREATE TABLE public.receipts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    seq integer NOT NULL,
    kind text NOT NULL,
    ref_id uuid NOT NULL,
    student_id uuid,
    payer_name text NOT NULL,
    description text NOT NULL,
    amount integer NOT NULL,
    payment_mode text NOT NULL,
    reference text,
    issued_by uuid,
    issued_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE SEQUENCE public.receipts_seq_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.receipts_seq_seq OWNED BY public.receipts.seq;
CREATE TABLE public.rooms (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    capacity integer NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.site_ads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text,
    image_url text,
    link_url text,
    link_label text,
    sort_order integer DEFAULT 0 NOT NULL,
    is_visible boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.site_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    label text NOT NULL,
    url text NOT NULL,
    description text,
    sort_order integer DEFAULT 0 NOT NULL,
    is_visible boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.site_videos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    description text,
    video_url text NOT NULL,
    category text,
    sort_order integer DEFAULT 0 NOT NULL,
    is_visible boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.student_profiles (
    student_id uuid NOT NULL,
    admission_seq integer NOT NULL,
    date_of_birth date,
    blood_group text,
    school_name text,
    course_name text,
    academic_session_id uuid,
    address text,
    city text,
    pincode text,
    father_name text,
    father_phone text,
    father_email text,
    father_occupation text,
    mother_name text,
    mother_phone text,
    mother_email text,
    mother_occupation text,
    emergency_contact_name text,
    emergency_contact_phone text,
    referred_by_name text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE SEQUENCE public.student_profiles_admission_seq_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.student_profiles_admission_seq_seq OWNED BY public.student_profiles.admission_seq;
CREATE TABLE public.study_bookings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    seat_id uuid NOT NULL,
    slot_id uuid NOT NULL,
    student_id uuid,
    member_name text NOT NULL,
    member_phone text,
    start_date date NOT NULL,
    end_date date NOT NULL,
    fee_amount integer NOT NULL,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    paid_at timestamp without time zone,
    created_by uuid,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.study_seats (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    seat_number text NOT NULL,
    zone text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.study_slots (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    start_time text NOT NULL,
    end_time text NOT NULL,
    monthly_fee integer NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.teacher_leaves (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    reason text NOT NULL,
    status public.teacher_leave_status DEFAULT 'PENDING'::public.teacher_leave_status NOT NULL,
    is_paid boolean DEFAULT true NOT NULL,
    review_note text,
    reviewed_by uuid,
    reviewed_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.teaching_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    teacher_id uuid NOT NULL,
    batch_id uuid NOT NULL,
    scope public.teaching_plan_scope NOT NULL,
    start_date date NOT NULL,
    end_date date NOT NULL,
    title text NOT NULL,
    details text,
    status public.teaching_plan_status DEFAULT 'PLANNED'::public.teaching_plan_status NOT NULL,
    completion_note text,
    completed_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.whatsapp_contacts (
    user_id uuid NOT NULL,
    phone text NOT NULL,
    opted_in boolean DEFAULT false NOT NULL,
    source text NOT NULL,
    recorded_by uuid,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.whatsapp_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid,
    direction text DEFAULT 'OUT'::text NOT NULL,
    phone text NOT NULL,
    type text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    status text DEFAULT 'QUEUED'::text NOT NULL,
    wa_message_id text,
    attempts integer DEFAULT 0 NOT NULL,
    error text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY public.office_documents ALTER COLUMN seq SET DEFAULT nextval('public.office_documents_seq_seq'::regclass);
ALTER TABLE ONLY public.receipts ALTER COLUMN seq SET DEFAULT nextval('public.receipts_seq_seq'::regclass);
ALTER TABLE ONLY public.student_profiles ALTER COLUMN admission_seq SET DEFAULT nextval('public.student_profiles_admission_seq_seq'::regclass);
ALTER TABLE ONLY public.academic_sessions
    ADD CONSTRAINT academic_sessions_name_unique UNIQUE (name);
ALTER TABLE ONLY public.academic_sessions
    ADD CONSTRAINT academic_sessions_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.class_adjustments
    ADD CONSTRAINT class_adjustments_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.email_preferences
    ADD CONSTRAINT email_preferences_pkey PRIMARY KEY (user_id);
ALTER TABLE ONLY public.face_profiles
    ADD CONSTRAINT face_profiles_pkey PRIMARY KEY (student_id);
ALTER TABLE ONLY public.fee_credit_applications
    ADD CONSTRAINT fee_credit_applications_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.fee_credits
    ADD CONSTRAINT fee_credits_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.fee_credits
    ADD CONSTRAINT fee_credits_referral_id_unique UNIQUE (referral_id);
ALTER TABLE ONLY public.office_documents
    ADD CONSTRAINT office_documents_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.office_documents
    ADD CONSTRAINT office_documents_seq_unique UNIQUE (seq);
ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_kind_ref_id_unique UNIQUE (kind, ref_id);
ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_seq_unique UNIQUE (seq);
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_name_unique UNIQUE (name);
ALTER TABLE ONLY public.rooms
    ADD CONSTRAINT rooms_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.site_ads
    ADD CONSTRAINT site_ads_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.site_links
    ADD CONSTRAINT site_links_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.site_videos
    ADD CONSTRAINT site_videos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.student_profiles
    ADD CONSTRAINT student_profiles_admission_seq_unique UNIQUE (admission_seq);
ALTER TABLE ONLY public.student_profiles
    ADD CONSTRAINT student_profiles_pkey PRIMARY KEY (student_id);
ALTER TABLE ONLY public.study_bookings
    ADD CONSTRAINT study_bookings_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.study_seats
    ADD CONSTRAINT study_seats_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.study_seats
    ADD CONSTRAINT study_seats_seat_number_unique UNIQUE (seat_number);
ALTER TABLE ONLY public.study_slots
    ADD CONSTRAINT study_slots_name_unique UNIQUE (name);
ALTER TABLE ONLY public.study_slots
    ADD CONSTRAINT study_slots_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.teacher_leaves
    ADD CONSTRAINT teacher_leaves_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.teaching_plans
    ADD CONSTRAINT teaching_plans_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.whatsapp_contacts
    ADD CONSTRAINT whatsapp_contacts_pkey PRIMARY KEY (user_id);
ALTER TABLE ONLY public.whatsapp_messages
    ADD CONSTRAINT whatsapp_messages_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.whatsapp_messages
    ADD CONSTRAINT whatsapp_messages_wa_message_id_unique UNIQUE (wa_message_id);
CREATE UNIQUE INDEX academic_sessions_one_current ON public.academic_sessions USING btree (is_current) WHERE (is_current = true);
CREATE INDEX study_bookings_seat_dates_idx ON public.study_bookings USING btree (seat_id, start_date, end_date);
CREATE INDEX teaching_plans_teacher_date_idx ON public.teaching_plans USING btree (teacher_id, start_date);
CREATE INDEX whatsapp_contacts_phone_idx ON public.whatsapp_contacts USING btree (phone);
CREATE INDEX whatsapp_messages_status_idx ON public.whatsapp_messages USING btree (status, updated_at);
ALTER TABLE ONLY public.class_adjustments
    ADD CONSTRAINT class_adjustments_class_id_classes_id_fk FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.class_adjustments
    ADD CONSTRAINT class_adjustments_created_by_users_id_fk FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.class_adjustments
    ADD CONSTRAINT class_adjustments_leave_id_teacher_leaves_id_fk FOREIGN KEY (leave_id) REFERENCES public.teacher_leaves(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.class_adjustments
    ADD CONSTRAINT class_adjustments_original_teacher_id_users_id_fk FOREIGN KEY (original_teacher_id) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.class_adjustments
    ADD CONSTRAINT class_adjustments_substitute_teacher_id_users_id_fk FOREIGN KEY (substitute_teacher_id) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.email_preferences
    ADD CONSTRAINT email_preferences_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.face_profiles
    ADD CONSTRAINT face_profiles_recorded_by_users_id_fk FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.face_profiles
    ADD CONSTRAINT face_profiles_student_id_users_id_fk FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.fee_credit_applications
    ADD CONSTRAINT fee_credit_applications_credit_id_fee_credits_id_fk FOREIGN KEY (credit_id) REFERENCES public.fee_credits(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.fee_credit_applications
    ADD CONSTRAINT fee_credit_applications_fee_plan_id_fee_plans_id_fk FOREIGN KEY (fee_plan_id) REFERENCES public.fee_plans(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.fee_credit_applications
    ADD CONSTRAINT fee_credit_applications_installment_id_fee_installments_id_fk FOREIGN KEY (installment_id) REFERENCES public.fee_installments(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.fee_credits
    ADD CONSTRAINT fee_credits_created_by_users_id_fk FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.fee_credits
    ADD CONSTRAINT fee_credits_referral_id_referrals_id_fk FOREIGN KEY (referral_id) REFERENCES public.referrals(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.fee_credits
    ADD CONSTRAINT fee_credits_student_id_users_id_fk FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.office_documents
    ADD CONSTRAINT office_documents_issued_by_users_id_fk FOREIGN KEY (issued_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.office_documents
    ADD CONSTRAINT office_documents_person_id_users_id_fk FOREIGN KEY (person_id) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_issued_by_users_id_fk FOREIGN KEY (issued_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.receipts
    ADD CONSTRAINT receipts_student_id_users_id_fk FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.student_profiles
    ADD CONSTRAINT student_profiles_academic_session_id_academic_sessions_id_fk FOREIGN KEY (academic_session_id) REFERENCES public.academic_sessions(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.student_profiles
    ADD CONSTRAINT student_profiles_student_id_users_id_fk FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.study_bookings
    ADD CONSTRAINT study_bookings_created_by_users_id_fk FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.study_bookings
    ADD CONSTRAINT study_bookings_seat_id_study_seats_id_fk FOREIGN KEY (seat_id) REFERENCES public.study_seats(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.study_bookings
    ADD CONSTRAINT study_bookings_slot_id_study_slots_id_fk FOREIGN KEY (slot_id) REFERENCES public.study_slots(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.study_bookings
    ADD CONSTRAINT study_bookings_student_id_users_id_fk FOREIGN KEY (student_id) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.teacher_leaves
    ADD CONSTRAINT teacher_leaves_reviewed_by_users_id_fk FOREIGN KEY (reviewed_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.teacher_leaves
    ADD CONSTRAINT teacher_leaves_teacher_id_users_id_fk FOREIGN KEY (teacher_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.teaching_plans
    ADD CONSTRAINT teaching_plans_batch_id_batches_id_fk FOREIGN KEY (batch_id) REFERENCES public.batches(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.teaching_plans
    ADD CONSTRAINT teaching_plans_teacher_id_users_id_fk FOREIGN KEY (teacher_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.whatsapp_contacts
    ADD CONSTRAINT whatsapp_contacts_recorded_by_users_id_fk FOREIGN KEY (recorded_by) REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.whatsapp_contacts
    ADD CONSTRAINT whatsapp_contacts_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.whatsapp_messages
    ADD CONSTRAINT whatsapp_messages_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.batches ADD COLUMN academic_session_id uuid;
ALTER TABLE public.classes ADD COLUMN mode text DEFAULT 'ONLINE'::text NOT NULL;
ALTER TABLE public.classes ADD COLUMN room_name text;
ALTER TABLE public.payroll_runs ADD COLUMN label text;
ALTER TABLE public.payroll_runs ADD COLUMN session_id uuid;
ALTER TABLE public.payslip_line_items ADD COLUMN source_key text;
ALTER TABLE public.payslips ADD COLUMN share_percent integer DEFAULT 0 NOT NULL;
ALTER TABLE public.platform_settings ADD COLUMN face_attendance_enabled boolean DEFAULT false NOT NULL;
ALTER TABLE public.platform_settings ADD COLUMN referral_requires_payment boolean DEFAULT true NOT NULL;
ALTER TABLE public.platform_settings ADD COLUMN referral_student_reward integer DEFAULT 0 NOT NULL;
ALTER TABLE public.platform_settings ADD COLUMN referral_teacher_bonus integer DEFAULT 0 NOT NULL;
ALTER TABLE public.platform_settings ADD COLUMN whatsapp_categories jsonb;
ALTER TABLE public.platform_settings ADD COLUMN whatsapp_enabled boolean DEFAULT false NOT NULL;
ALTER TABLE public.referrals ADD COLUMN referrer_role text DEFAULT 'STUDENT'::text NOT NULL;
ALTER TABLE public.referrals ADD COLUMN reward_amount integer DEFAULT 0 NOT NULL;
ALTER TABLE public.referrals ADD COLUMN reward_applied_at timestamp without time zone;
ALTER TABLE public.referrals ADD COLUMN reward_status referral_reward_status DEFAULT 'NONE'::referral_reward_status NOT NULL;
ALTER TABLE public.student_registrations ADD COLUMN admission_details jsonb;
ALTER TABLE public.student_registrations ADD COLUMN referral_code text;
ALTER TABLE public.teacher_pay_profiles ADD COLUMN share_percent integer DEFAULT 0 NOT NULL;
ALTER TABLE public.teacher_payout_details ADD COLUMN account_type text;
ALTER TABLE public.teacher_payout_details ADD COLUMN bank_name text;
ALTER TABLE public.teacher_payout_details ADD COLUMN branch_name text;
ALTER TABLE public.teacher_payout_details ADD COLUMN pan_number text;
ALTER TABLE public.batches ADD CONSTRAINT batches_academic_session_id_academic_sessions_id_fk FOREIGN KEY (academic_session_id) REFERENCES public.academic_sessions(id) ON DELETE SET NULL;
ALTER TABLE public.payroll_runs ADD CONSTRAINT payroll_runs_session_id_academic_sessions_id_fk FOREIGN KEY (session_id) REFERENCES public.academic_sessions(id) ON DELETE RESTRICT;
ALTER TABLE public.payslip_line_items ADD CONSTRAINT payslip_line_items_payslip_id_source_key_unique UNIQUE (payslip_id, source_key);
CREATE UNIQUE INDEX referrals_one_per_referred_user ON public.referrals USING btree (referred_user_id) WHERE (referred_user_id IS NOT NULL);

COMMIT;
