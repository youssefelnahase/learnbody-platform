-- LearnBody Platform — Migration 004: modules restructure (v3.0 Phase 1)
--
-- WHAT THIS DOES
--   Repurposes the existing tables WITHOUT renaming them (a table rename
--   would risk the live data):
--     courses  row = MODULE  (a body system, e.g. CNS)
--     modules  row = SUBJECT (a material inside a module, e.g. Physiology)
--     lessons  row = LESSON  (unchanged — still points at modules.subject)
--   Steps:
--     (a) Create Module "CNS" (courses row, slug 'cns', published).
--     (b) Create Subjects "Physiology" and "Anatomy" under CNS.
--     (c) Move the Sensation lesson(s) into the Physiology subject.
--     (d) Retire the old "Sensation" course row (status -> 'draft').
--     (e) Grandfather the test purchase: re-point it at the CNS module so
--         My Library still shows CNS as owned.
--     (f) Re-point learning_paths.course_ids from Sensation to CNS.
--     (g) Set the 49 "coming_soon" placeholder courses to 'draft' so the
--         public catalog no longer lists 49 empty courses. They stay
--         visible in admin as drafts, to be converted to lessons later.
--     (h) Create planned lesson rows (status 'coming_soon') for the CNS
--         neuro topics from the first-50 list: topics 2-15 under
--         Physiology, topics 16-25 under Anatomy. Topic 1 (Sensation)
--         is NOT duplicated — the existing lesson is moved in step (c).
--         Non-CNS topics (26-50: internal / cardiology / pharma) stay as
--         draft course rows for now; their modules do not exist yet.
--
-- HOW TO APPLY (one-time, manual step — DO NOT run from the app):
--   1. Open the Supabase Dashboard for the learnbody-platform project.
--   2. Go to SQL Editor -> New query.
--   3. Paste this whole file and press Run.
--   4. Verify with the checks at the bottom of this file.
--
-- IDEMPOTENCY
--   Safe to run twice: the CNS row uses ON CONFLICT (slug) DO NOTHING,
--   subjects and planned lessons use WHERE NOT EXISTS on their natural
--   keys, and every UPDATE is written so a second run changes nothing.
--
-- ASSUMPTIONS (checked against the app code, not the live DB):
--   - public.courses.slug has a UNIQUE constraint (slugs are used as URL
--     keys everywhere). If it does not, step (a) will fail with a clear
--     error and nothing else in this file will have run — add the unique
--     index first, then re-run.
--   - public.lessons.slug is treated as unique by the app, but this file
--     does NOT rely on that: planned lessons use WHERE NOT EXISTS.
--   - The old "Sensation" course row exists with slug 'sensation'. If it
--     was already retired, the guarded steps (c)-(f) simply do nothing.
--
-- PRICE — READ THIS
--   CNS is created with price_egp = 0, which means "price not set yet".
--   NO price is invented here. The app treats a published module with
--   price 0 as not buyable (no price shown, waitlist/wishlist instead of
--   a buy button, checkout refuses it) until the owner sets the real
--   module price in /admin/courses (EGP field on the module row) and the
--   module is published. Do NOT publish CNS to buyers before setting it.

do $$
declare
  v_cns_id uuid;
  v_sensation_id uuid;
  v_phys_id uuid;
  v_anat_id uuid;
begin
  ------------------------------------------------------------------
  -- (a) Module "CNS" — courses row, slug 'cns', published, NO price.
  -- category/level are legacy columns the old admin form still writes;
  -- they are no longer shown publicly (a module spans subjects).
  ------------------------------------------------------------------
  insert into public.courses
    (slug, title_en, title_ar, description_en, category, level, price_egp, status)
  values
    ('cns',
     'Central Nervous System',
     'الجهاز العصبي المركزي',
     'The central nervous system — brain and spinal cord: physiology, anatomy and more, in one module.',
     'physiology',
     'beginner',
     0,            -- 0 = price not set yet; set it in /admin/courses at publish time.
     'published')
  on conflict (slug) do nothing
  returning id into v_cns_id;

  -- If the row already existed (second run), resolve its id without
  -- touching its status — an admin's deliberate status change wins.
  if v_cns_id is null then
    select id into v_cns_id from public.courses where slug = 'cns';
  end if;

  if v_cns_id is null then
    raise exception 'Migration 004 failed: could not create or find the CNS module row.';
  end if;

  -- The old Sensation course row (if it still exists).
  select id into v_sensation_id from public.courses where slug = 'sensation';

  ------------------------------------------------------------------
  -- (b) Subjects under CNS: Physiology (sort 1) and Anatomy (sort 2).
  ------------------------------------------------------------------
  select id into v_phys_id
    from public.modules
   where course_id = v_cns_id and title_en = 'Physiology';

  if v_phys_id is null then
    insert into public.modules (course_id, title_en, title_ar, sort_order)
    values (v_cns_id, 'Physiology', 'فسيولوجيا', 1)
    returning id into v_phys_id;
  end if;

  select id into v_anat_id
    from public.modules
   where course_id = v_cns_id and title_en = 'Anatomy';

  if v_anat_id is null then
    insert into public.modules (course_id, title_en, title_ar, sort_order)
    values (v_cns_id, 'Anatomy', 'تشريح', 2)
    returning id into v_anat_id;
  end if;

  ------------------------------------------------------------------
  -- (c) Move the Sensation lesson(s) into the Physiology subject.
  --     Its MCQs, flashcards, video and assets move with it — they all
  --     point at the lesson, not at the old course row.
  ------------------------------------------------------------------
  if v_sensation_id is not null then
    update public.lessons
       set module_id = v_phys_id
     where module_id in (
       select id from public.modules where course_id = v_sensation_id
     );
  end if;

  ------------------------------------------------------------------
  -- (d) Retire the old "Sensation" course row. Do NOT delete it yet —
  --     deletion only after the move is verified live (spec §7 step 4).
  ------------------------------------------------------------------
  update public.courses set status = 'draft' where slug = 'sensation';

  ------------------------------------------------------------------
  -- (e) Grandfather the test purchase (Youssef's own account, Sensation,
  --     EGP 75, status 'paid'): re-point it at the CNS module so his
  --     My Library shows CNS as owned after the move.
  ------------------------------------------------------------------
  if v_sensation_id is not null then
    update public.purchases
       set course_id = v_cns_id
     where course_id = v_sensation_id
       and status = 'paid';
  end if;

  ------------------------------------------------------------------
  -- (f) Re-point learning paths from the old Sensation id to CNS.
  -- NOTE: learning_paths.course_ids is a JSONB array of id strings in
  -- the live DB (NOT a native Postgres array), so ANY()/array_replace()
  -- fail with 42809 ("op ANY/ALL requires array on right side"). Use
  -- jsonb operators instead. The ::jsonb cast also covers a plain json
  -- column. The whole DO block is atomic, so a failure here rolls back
  -- everything — it is safe to re-run this file after fixing it.
  ------------------------------------------------------------------
  if v_sensation_id is not null then
    update public.learning_paths
       set course_ids = (
         select jsonb_agg(
           case when elem = to_jsonb(v_sensation_id::text)
                then to_jsonb(v_cns_id::text)
                else elem end
         )
         from jsonb_array_elements(course_ids::jsonb) as elem
       )
     where (course_ids::jsonb) @> to_jsonb(v_sensation_id::text);
  end if;

  ------------------------------------------------------------------
  -- (g) The 49 "coming_soon" placeholder courses become drafts: the
  --     public catalog no longer lists 49 empty courses. They stay in
  --     admin as drafts to be converted to lessons later. CNS itself
  --     is excluded (slug <> 'cns').
  ------------------------------------------------------------------
  update public.courses
     set status = 'draft'
   where status = 'coming_soon'
     and slug <> 'cns';

  ------------------------------------------------------------------
  -- (h) Planned lesson rows (status 'coming_soon') for the CNS neuro
  --     topics from the first-50 list
  --     (~/workspace/medical-library-sensation-starter.md, section 5).
  --     Arabic titles are copied verbatim from that list; English
  --     titles are plain working translations of the same topics.
  --     Video is free per the platform rule, so is_video_free = true;
  --     duration 60 is a placeholder until the real video is produced.
  --     Topic 1 (Sensation) is deliberately NOT inserted here — the
  --     existing lesson was moved in step (c).
  ------------------------------------------------------------------

  -- Physiology subject: topics 2-15.
  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'action-potential', 'Action Potential Step by Step', 'جهد الفعل خطوة بخطوة', 60, 2, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'action-potential');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'synapse-neurotransmitters', 'The Synapse and Neurotransmitters', 'المشبك العصبي والنواقل العصبية', 60, 3, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'synapse-neurotransmitters');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'brain-signals-120-ms', 'How the Brain Sends Signals at 120 m/s', 'كيف يرسل الدماغ إشارات بسرعة 120 م/ث؟', 60, 4, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'brain-signals-120-ms');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'autonomic-nervous-system', 'The Sympathetic and Parasympathetic Nervous Systems', 'الجهاز العصبي الودي ونظير الودي', 60, 5, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'autonomic-nervous-system');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'memory-formation-storage', 'Memory: How It Forms and Is Stored', 'الذاكرة: كيف تتكون وتتخزن؟', 60, 6, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'memory-formation-storage');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'sleep-stages-importance', 'Sleep: Its Stages and Why It Matters', 'النوم: مراحله وليه مهم؟', 60, 7, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'sleep-stages-importance');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'pain-types-pathways', 'Pain: Its Types and Pathways', 'الألم: أنواعه ومساراته', 60, 8, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'pain-types-pathways');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'neural-reflexes', 'Neural Reflexes', 'المنعكسات العصبية', 60, 9, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'neural-reflexes');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'cns-vs-pns', 'Central vs Peripheral Nervous System', 'الجهاز العصبي المركزي مقابل الطرفي', 60, 10, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'cns-vs-pns');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'balance-vestibular-system', 'Balance and the Vestibular System', 'التوازن والجهاز الدهليزي', 60, 11, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'balance-vestibular-system');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'vision-eye-to-brain', 'Vision: From the Eye to the Brain', 'الرؤية: من العين للدماغ', 60, 12, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'vision-eye-to-brain');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'hearing-how-we-hear', 'Hearing: How We Hear', 'السمع: كيف نسمع؟', 60, 13, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'hearing-how-we-hear');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'smell-and-taste', 'Smell and Taste', 'الشم والتذوق', 60, 14, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'smell-and-taste');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_phys_id, 'movement-idea-to-muscle', 'Movement: From Idea to Muscle', 'الحركة: من الفكرة للعضلة', 60, 15, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'movement-idea-to-muscle');

  -- Anatomy subject: topics 16-25.
  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'heart-anatomy-60-seconds', 'The Heart: Anatomy in 60 Seconds', 'القلب: التشريح في 60 ثانية', 60, 1, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'heart-anatomy-60-seconds');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'lungs-respiratory-system', 'The Lungs and the Respiratory System', 'الرئتان والجهاز التنفسي', 60, 2, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'lungs-respiratory-system');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'kidney-filtration-unit', 'The Kidney: The Filtration Unit', 'الكلية: وحدة الترشيح', 60, 3, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'kidney-filtration-unit');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'liver-body-factory', 'The Liver: The Body''s Factory', 'الكبد: مصنع الجسم', 60, 4, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'liver-body-factory');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'brain-regions-functions', 'The Brain: Key Regions and Functions', 'الدماغ: أهم المناطق ووظائفها', 60, 5, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'brain-regions-functions');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'spine-spinal-cord', 'The Spine and the Spinal Cord', 'العمود الفقري والحبل الشوكي', 60, 6, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'spine-spinal-cord');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'bones-joints-essentials', 'Essential Bones and Joints', 'العظام والمفاصل الأساسية', 60, 7, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'bones-joints-essentials');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'digestive-system-food-journey', 'The Digestive System: The Journey of Food', 'الجهاز الهضمي: رحلة الطعام', 60, 8, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'digestive-system-food-journey');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'major-blood-vessels', 'The Major Blood Vessels', 'الأوعية الدموية الكبرى', 60, 9, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'major-blood-vessels');

  insert into public.lessons
    (module_id, slug, title_en, title_ar, video_duration_sec, sort_order, is_video_free, status)
  select v_anat_id, 'main-body-muscles', 'The Body''s Main Muscles', 'عضلات الجسم الأساسية', 60, 10, true, 'coming_soon'
   where not exists (select 1 from public.lessons where slug = 'main-body-muscles');

  raise notice 'Migration 004 done. CNS module id: %, Physiology subject id: %, Anatomy subject id: %',
    v_cns_id, v_phys_id, v_anat_id;
  raise notice 'REMINDER: set the CNS module price in /admin/courses before buyers can buy it (price is 0 = not set).';
end $$;

-- VERIFICATION (run these after the migration, before deleting anything):
--   1. CNS exists and is published with no price:
--      select slug, title_en, status, price_egp from public.courses where slug = 'cns';
--      -- expect: cns | Central Nervous System | published | 0
--   2. Subjects exist under CNS:
--      select m.title_en, m.title_ar from public.modules m
--        join public.courses c on c.id = m.course_id where c.slug = 'cns' order by m.sort_order;
--      -- expect: Physiology, Anatomy
--   3. Sensation lesson moved into Physiology:
--      select l.slug, l.title_en, m.title_en as subject from public.lessons l
--        join public.modules m on m.id = l.module_id
--        join public.courses c on c.id = m.course_id
--       where l.slug = 'sensation';
--      -- expect: sensation | ... | Physiology (and the course is cns)
--   4. Old Sensation course retired, no coming_soon courses left public:
--      select slug, status from public.courses where slug = 'sensation';
--      -- expect: draft
--      select count(*) from public.courses where status = 'coming_soon';
--      -- expect: 0
--   5. Test purchase grandfathered (Youssef's account):
--      select course_id, status, price_paid_egp from public.purchases
--       where status = 'paid' order by purchased_at desc limit 5;
--      -- expect: the newest paid row points at the CNS module id (from the notice above).
--   6. Planned lessons created (24 rows: 14 Physiology + 10 Anatomy):
--      select count(*) from public.lessons l
--        join public.modules m on m.id = l.module_id
--        join public.courses c on c.id = m.course_id
--       where c.slug = 'cns' and l.status = 'coming_soon';
--      -- expect: 24
--   7. Learning paths re-pointed (course_ids is a JSONB array — use @>):
--      select slug from public.learning_paths
--       where (course_ids::jsonb) @> to_jsonb((select id::text from public.courses where slug = 'cns'));
--      -- expect: the "physiology-foundations" path (which listed Sensation) appears here.
--
-- AFTER VERIFYING LIVE (spec §7 step 4): only then may the old
-- "Sensation" course row be deleted — and only after confirming
-- /courses/sensation redirects to the Sensation lesson inside CNS and
-- My Library still shows CNS as owned.
