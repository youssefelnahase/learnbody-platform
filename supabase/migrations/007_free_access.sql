-- LearnBody Platform — Migration 007: free-access controls (v3.0 §12)
--
-- WHAT THIS DOES
--   Adds ONE column to each of the three hierarchy tables:
--     lessons.access_level  — free-access level for one lesson
--     modules.access_level  — free-access level for a whole SUBJECT
--     courses.access_level  — free-access level for a whole MODULE
--   Values: 'paid' (default — everything behind the module purchase),
--   'video_only' (only the video is free; summary / MCQs / flashcards
--   stay behind the purchase), 'full' (video + summary + MCQs +
--   flashcards ALL open to everyone — no purchase row, no waitlist, no
--   request). Effective access for a lesson is the MOST permissive of
--   (lesson, its subject, its module): full > video_only > paid
--   (see resolveLessonAccess in lib/access.ts — the single helper every
--   gate uses).
--
--   Then backfills the lesson column from the existing flag:
--     lessons with is_video_free = true become 'video_only'.
--   is_video_free itself is LEFT UNTOUCHED for backwards compatibility
--   — the new column is the source of truth going forward, and the
--   access helper still treats is_video_free = true as video-free.
--
--   The pre-existing ability to open a lesson to anyone without a
--   request or payment is exactly the 'full' level and keeps working:
--   a fully-free lesson's summary asset, questions and flashcards are
--   returned even for anonymous / logged-out visitors.
--
-- HOW TO APPLY (one-time, manual step — DO NOT run from the app):
--   1. Open the Supabase Dashboard for the learnbody-platform project.
--   2. Go to SQL Editor -> New query.
--   3. Paste this whole file and press Run.
--   4. Verify with the checks at the bottom of this file.
--   5. Mark the first lesson fully free ONLY as part of the §13
--      post-deploy population step (separate follow-up, not this file).
--
-- IDEMPOTENCY
--   Safe to run twice: `add column if not exists`, CHECK constraints
--   added only when missing (same pattern as migration 006), and the
--   backfill only touches rows still on the default 'paid' — a second
--   run changes nothing, and an admin's deliberate level is never
--   overwritten by the backfill.

-- (a) The column on all three tables.
alter table public.lessons
  add column if not exists access_level text not null default 'paid';
alter table public.modules
  add column if not exists access_level text not null default 'paid';
alter table public.courses
  add column if not exists access_level text not null default 'paid';

-- (b) CHECK constraints, added only if missing (plain ADD CONSTRAINT
--     would fail on a second run of this file).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lessons_access_level_check') then
    alter table public.lessons
      add constraint lessons_access_level_check
        check (access_level in ('paid', 'video_only', 'full'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'modules_access_level_check') then
    alter table public.modules
      add constraint modules_access_level_check
        check (access_level in ('paid', 'video_only', 'full'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'courses_access_level_check') then
    alter table public.courses
      add constraint courses_access_level_check
        check (access_level in ('paid', 'video_only', 'full'));
  end if;
end $$;

-- (c) Backfill lessons from the existing flag. Only rows still on the
--     default 'paid' are touched, so an admin's deliberate level (set
--     after a first run, or by the app before this migration) survives
--     a re-run. is_video_free itself is NOT changed.
update public.lessons
   set access_level = 'video_only'
 where is_video_free = true
   and access_level = 'paid';

-- VERIFICATION (run after the migration):
--   select column_name, data_type, column_default from information_schema.columns
--     where table_name in ('lessons', 'modules', 'courses') and column_name = 'access_level';
--   -- expect: 3 rows, text, default 'paid' on each table
--   select conname, pg_get_constraintdef(oid) from pg_constraint
--    where conname in ('lessons_access_level_check', 'modules_access_level_check', 'courses_access_level_check');
--   -- expect: 3 rows, each CHECK (access_level IN ('paid', 'video_only', 'full'))
--   select count(*) from public.lessons where is_video_free = true and access_level <> 'video_only';
--   -- expect: 0 (every video-free lesson was backfilled; lessons with an
--   -- admin-set 'full' are not counted here because is_video_free lessons
--   -- that were already 'full' keep 'full')
--   select count(*) from public.lessons where access_level not in ('paid', 'video_only', 'full');
--   -- expect: 0
--   select count(*) from public.modules where access_level not in ('paid', 'video_only', 'full');
--   -- expect: 0
--   select count(*) from public.courses where access_level not in ('paid', 'video_only', 'full');
--   -- expect: 0
--   -- Re-running this file must change nothing (second run: 0 rows updated).
