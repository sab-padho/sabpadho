-- ============================================================================
-- Maintenance (OPT-IN): reset_all_catalog_data.sql
--
-- Empties every catalog / activity table so both portals start from a truly blank
-- slate. Run this ONLY if, after `20261129_010_remove_all_seed_mock_data.sql`,
-- the Admin Question Bank or the learner catalog still shows rows that you did
-- not create — i.e. the project was seeded by an older generation of the repo
-- whose sample IDs the targeted purge did not know about.
--
-- It keeps: admin_users (staff logins), admin_invite_dispatches, payment/Razorpay
-- config and the learners/password_directory tables (real sign-ups).
-- It deletes: every exam, subject, chapter, note, question, mock paper, plan,
-- coupon, announcement, audit log, daily metric and all learner activity rows.
--
-- Safe to run twice.
-- ============================================================================

begin;

do $$
declare
    target text;
    targets text[] := array[
        'questions',
        'chapter_notes',
        'chapters',
        'subjects',
        'mock_tests',
        'exams',
        'plans',
        'coupons',
        'announcements',
        'activity_logs',
        'daily_metrics',
        'saved_questions',
        'revision_queue',
        'practice_attempts',
        'mock_attempts'
    ];
begin
    foreach target in array targets loop
        if to_regclass(format('public.%I', target)) is not null then
            execute format('truncate table public.%I cascade', target);
        end if;
    end loop;
end $$;

commit;

-- Verify afterwards (optional):
--   select 'exams', count(*) from public.exams
--   union all select 'subjects', count(*) from public.subjects
--   union all select 'chapters', count(*) from public.chapters
--   union all select 'questions', count(*) from public.questions
--   union all select 'mock_tests', count(*) from public.mock_tests;
