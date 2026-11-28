-- LearnBody Platform — Migration 006: final exams + certificates (v3.0 Phase 3)
--
-- WHAT THIS DOES
--   (a) Exam config on the module (`courses` row IS a module in v3):
--         exam_question_count — how many questions the final exam draws
--           from the module's lesson banks (NULL = use the whole available
--           bank; the size is set per module in admin, scaled to the
--           module's size — there is no fixed number).
--         exam_pass_pct — the pass mark, percent. DEFAULT 75 (decided
--           2026-11-28; the spec §8 mention of 70% is superseded by the
--           §5.1 / §11 decision of 75%).
--   (b) New table `exam_attempts`: one row per finished final-exam
--       attempt (retakes allowed — each attempt is recorded).
--         user_id, module_id (courses.id), score, total, passed,
--         answers (jsonb array of {question_id, lesson_id,
--         selected_index, correct}), created_at.
--       The score is recomputed server-side in /api/exams/attempt from
--       the database rows — the client's number is never trusted.
--   (c) New table `certificates`: one row per module per student
--       (UNIQUE (user_id, module_id)). Passing re-issues / overwrites
--       the same row — duplicates are never created.
--         user_id, module_id (courses.id), exam_attempt_id (the passing
--         attempt; SET NULL if that attempt row is deleted),
--         student_name, issued_at, r2_pdf_key (the generated PDF in the
--         private R2 bucket, served by short-lived signed URL).
--
-- HOW TO APPLY (one-time, manual step — DO NOT run from the app):
--   1. Open the Supabase Dashboard for the learnbody-platform project.
--   2. Go to SQL Editor -> New query.
--   3. Paste this whole file and press Run.
--   The final exam works without these tables only as a locked page:
--   POST /api/exams/attempt returns a clear error until the tables
--   exist, so apply it before announcing the feature.
--
-- IDEMPOTENCY
--   Safe to run twice: `add column if not exists`, `create table if
--   not exists`, `drop policy if exists` before each `create policy`,
--   `create index if not exists`, and the unique index is created
--   with `create unique index if not exists`.
--
-- RLS
--   Same pattern as migrations 003 / 005: signed-in users may insert
--   their own exam attempts and view their own attempts and
--   certificates; the API routes use the service-role client, which
--   bypasses RLS, so no admin policy is needed here. Certificates are
--   insert/update-only from the server (passing the exam) — there is
--   deliberately NO client insert policy for `certificates`, so a
--   certificate can never be self-issued from the browser.

-- (a) Exam config on the module.
alter table public.courses
  add column if not exists exam_question_count integer;
alter table public.courses
  add column if not exists exam_pass_pct integer not null default 75;
-- CHECK constraints are added only if missing (plain ADD CONSTRAINT
-- would fail on a second run of this file).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'courses_exam_pass_pct_range') then
    alter table public.courses
      add constraint courses_exam_pass_pct_range
        check (exam_pass_pct >= 1 and exam_pass_pct <= 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'courses_exam_question_count_nonnegative') then
    alter table public.courses
      add constraint courses_exam_question_count_nonnegative
        check (exam_question_count is null or exam_question_count >= 1);
  end if;
end $$;

-- (b) Final-exam attempts.
create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module_id uuid not null references public.courses(id) on delete cascade,
  score integer not null default 0 check (score >= 0),
  total integer not null check (total > 0),
  passed boolean not null default false,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint exam_attempts_score_le_total check (score <= total)
);

alter table public.exam_attempts enable row level security;

drop policy if exists "Users can insert their own exam attempts" on public.exam_attempts;
create policy "Users can insert their own exam attempts"
  on public.exam_attempts for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can view their own exam attempts" on public.exam_attempts;
create policy "Users can view their own exam attempts"
  on public.exam_attempts for select to authenticated
  using (auth.uid() = user_id);

create index if not exists exam_attempts_user_module_idx
  on public.exam_attempts (user_id, module_id);
create index if not exists exam_attempts_module_idx
  on public.exam_attempts (module_id);
create index if not exists exam_attempts_created_at_idx
  on public.exam_attempts (created_at desc);

-- (c) Certificates — one per module per student.
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module_id uuid not null references public.courses(id) on delete cascade,
  exam_attempt_id uuid references public.exam_attempts(id) on delete set null,
  student_name text not null,
  issued_at timestamptz not null default now(),
  r2_pdf_key text not null
);

alter table public.certificates enable row level security;

drop policy if exists "Users can view their own certificates" on public.certificates;
create policy "Users can view their own certificates"
  on public.certificates for select to authenticated
  using (auth.uid() = user_id);

-- One certificate per module per student. Re-passing re-issues (upsert)
-- the same row; this constraint is what makes that safe.
create unique index if not exists certificates_user_module_unique
  on public.certificates (user_id, module_id);

create index if not exists certificates_user_idx
  on public.certificates (user_id);
create index if not exists certificates_module_idx
  on public.certificates (module_id);

-- VERIFICATION (run after the migration):
--   select column_name, data_type, column_default from information_schema.columns
--     where table_name = 'courses' and column_name in ('exam_question_count', 'exam_pass_pct');
--   -- expect: exam_question_count integer (no default), exam_pass_pct integer default 75
--   select count(*) from public.exam_attempts;   -- expect: 0
--   select count(*) from public.certificates;    -- expect: 0
--   select * from pg_policies where tablename in ('exam_attempts', 'certificates');
--   -- expect: the three policies above (2x exam_attempts, 1x certificates).
