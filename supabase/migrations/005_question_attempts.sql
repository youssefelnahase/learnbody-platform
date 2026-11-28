-- LearnBody Platform — Migration 005: question_attempts (v3.0 Phase 2)
--
-- WHAT THIS DOES
--   Adds the `question_attempts` table that records one row per finished
--   quiz attempt on a lesson's questions page (exam mode and study mode;
--   reveal mode never saves — it shows the answers upfront for revision).
--   Columns:
--     user_id     who attempted it (profiles.id, cascade on delete)
--     lesson_id   which lesson's bank was attempted (cascade on delete)
--     mode        'reveal' | 'exam' | 'study' (only 'exam'/'study' are
--                 ever inserted by the app; 'reveal' is allowed by the
--                 CHECK so a future revision-mode record stays valid)
--     score       how many answers were correct (recomputed server-side
--                 in /api/questions/attempt — the client's number is
--                 never trusted)
--     total       how many questions the attempt covered
--     answers     jsonb array of {question_id, selected_index, correct}
--     created_at  when the attempt was finished
--
-- HOW TO APPLY (one-time, manual step — DO NOT run from the app):
--   1. Open the Supabase Dashboard for the learnbody-platform project.
--   2. Go to SQL Editor -> New query.
--   3. Paste this whole file and press Run.
--   The questions page works without this table for anonymous/preview
--   use, but POST /api/questions/attempt returns a clear error until
--   the table exists, so apply it before announcing the feature.
--
-- IDEMPOTENCY
--   Safe to run twice: `create table if not exists`, `drop policy if
--   exists` before each `create policy`, and `create index if not
--   exists` throughout.
--
-- RLS
--   Same pattern as migration 003 (manual_payments): signed-in users may
--   insert their own attempts and view their own attempts; the admin
--   API routes use the service-role client, which bypasses RLS, so no
--   admin policy is needed here.

create table if not exists public.question_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  mode text not null check (mode in ('reveal', 'exam', 'study')),
  score integer not null default 0 check (score >= 0),
  total integer not null check (total >= 0),
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint question_attempts_score_le_total check (score <= total)
);

alter table public.question_attempts enable row level security;

drop policy if exists "Users can insert their own question attempts" on public.question_attempts;
create policy "Users can insert their own question attempts"
  on public.question_attempts for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can view their own question attempts" on public.question_attempts;
create policy "Users can view their own question attempts"
  on public.question_attempts for select to authenticated
  using (auth.uid() = user_id);

create index if not exists question_attempts_user_lesson_idx
  on public.question_attempts (user_id, lesson_id);
create index if not exists question_attempts_lesson_idx
  on public.question_attempts (lesson_id);
create index if not exists question_attempts_created_at_idx
  on public.question_attempts (created_at desc);

-- VERIFICATION (run after the migration):
--   select count(*) from public.question_attempts;  -- expect: 0
--   \d public.question_attempts                    -- check columns + checks
--   select * from pg_policies where tablename = 'question_attempts';
--   -- expect: the two policies above (insert own / select own).
