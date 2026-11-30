-- Migration: 20261129_010_remove_all_seed_mock_data
-- Description: Purges all pre-seeded mock/demo catalog, curriculum, questions, mock tests,
--              exams, plans, coupons, announcements, dummy learners, and sample metrics
--              inserted by earlier bootstrap migrations (004, 006 & 008) so both the Admin
--              Portal and the Main SabPadho learner portal operate strictly on real data.
--
-- Notes:
--  * Every statement is guarded: tables/columns that do not exist in a given deployment are
--    skipped instead of raising 42703/42P01, so this migration is safe to run on any schema
--    version produced by migrations 004 through 009 (and repeat-safe).
--  * Learner activity tables from 005/009 use `learner_email` as the owner column; older or
--    newer variants may use `learner_id`, so both are handled when present.

begin;

-- ============================================================================
-- 0. helpers (session-scoped, dropped automatically at the end of the session)
-- ============================================================================

create or replace function pg_temp.has_column(p_table text, p_column text)
returns boolean
language sql
stable
as $$
    select exists (
        select 1
          from information_schema.columns
         where table_schema = 'public'
           and table_name = p_table
           and column_name = p_column
    );
$$;

-- Builds "<column> in ('a', 'b')" only when the column actually exists.
create or replace function pg_temp.pred(p_table text, p_column text, p_values text[])
returns text[]
language plpgsql
as $$
declare
    v_list text;
begin
    if p_values is null or coalesce(array_length(p_values, 1), 0) = 0 then
        return array[]::text[];
    end if;

    if not pg_temp.has_column(p_table, p_column) then
        return array[]::text[];
    end if;

    select string_agg(quote_literal(value), ', ' order by value)
      into v_list
      from unnest(p_values) as value;

    return array[format('%I in (%s)', p_column, v_list)];
end;
$$;

-- Runs "delete from <table> where <pred1> or <pred2> ..." and skips empty predicate sets.
create or replace function pg_temp.purge(p_table text, p_predicates text[])
returns integer
language plpgsql
as $$
declare
    v_rows integer := 0;
begin
    if p_predicates is null or coalesce(array_length(p_predicates, 1), 0) = 0 then
        return 0;
    end if;

    execute format(
        'delete from public.%I where %s',
        p_table,
        array_to_string(p_predicates, ' or ')
    );
    get diagnostics v_rows = row_count;
    return v_rows;
end;
$$;

-- ============================================================================
-- 1. PURGE SEEDED LEARNER ACTIVITY (shelf, revision, practice, mock attempts)
-- ============================================================================

do $$
declare
    seed_question_ids text[] := array[
        'qa-pct-1', 'qa-pct-2', 'qa-pl-2', 'qa-tw-1', 'qa-ratio-1',
        'gi-syl-1', 'gi-code-1', 'gi-series-1',
        'en-syn-1', 'en-idiom-1', 'en-error-1',
        'ga-polity-1', 'ga-geo-2', 'ga-science-1',
        'hi-muh-1'
    ];
    seed_chapter_ids text[] := array[
        'maths-percentages', 'maths-profit-loss', 'maths-time-work', 'maths-ratio-proportion', 'maths-averages',
        'reasoning-syllogisms', 'reasoning-coding-decoding', 'reasoning-number-series', 'reasoning-blood-relations', 'reasoning-direction-sense',
        'english-synonyms', 'english-idioms', 'english-spotting-errors', 'english-fill-blanks', 'english-one-word',
        'gk-indian-polity', 'gk-geography', 'gk-modern-history', 'gk-general-science', 'gk-static-gk',
        'hindi-muhavare', 'hindi-paryayvachi', 'hindi-vakya-shuddhi', 'hindi-sandhi', 'hindi-samas'
    ];
    seed_subject_ids text[] := array['maths', 'reasoning', 'english', 'gk', 'hindi'];
    seed_paper_ids text[] := array[
        'mock-03', 'mock-04', 'mini-06',
        'quant-sec-07', 'reasoning-sec-06', 'english-sec-07',
        'chsl-mini-01', 'gd-mini-01', 'rrb-ntpc-01', 'ibps-po-01'
    ];
    seed_learner_ids text[] := array['L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046'];
    seed_emails text[] := array[
        'test@gmail.com',
        'aarav.sharma@example.com', 'meera.patil@example.com', 'riya.shah@example.com',
        'kabir.nair@example.com', 'ananya.deshmukh@example.com', 'vihaan.iyer@example.com'
    ];
begin
    -- 005/009 tables: saved_questions(learner_email, question_id)
    if to_regclass('public.saved_questions') is not null then
        perform pg_temp.purge('saved_questions',
            pg_temp.pred('saved_questions', 'question_id', seed_question_ids)
            || pg_temp.pred('saved_questions', 'learner_email', seed_emails)
            || pg_temp.pred('saved_questions', 'learner_id', seed_learner_ids)
        );
    end if;

    -- 005/009 tables: revision_queue(learner_email, question_id)
    if to_regclass('public.revision_queue') is not null then
        perform pg_temp.purge('revision_queue',
            pg_temp.pred('revision_queue', 'question_id', seed_question_ids)
            || pg_temp.pred('revision_queue', 'learner_email', seed_emails)
            || pg_temp.pred('revision_queue', 'learner_id', seed_learner_ids)
        );
    end if;

    -- 005/009 tables: practice_attempts(learner_email, chapter_id)
    if to_regclass('public.practice_attempts') is not null then
        perform pg_temp.purge('practice_attempts',
            pg_temp.pred('practice_attempts', 'chapter_id', seed_chapter_ids)
            || pg_temp.pred('practice_attempts', 'subject_id', seed_subject_ids)
            || pg_temp.pred('practice_attempts', 'learner_email', seed_emails)
            || pg_temp.pred('practice_attempts', 'learner_id', seed_learner_ids)
        );
    end if;

    -- 005/009 tables: mock_attempts(learner_email, paper_id)
    if to_regclass('public.mock_attempts') is not null then
        perform pg_temp.purge('mock_attempts',
            pg_temp.pred('mock_attempts', 'paper_id', seed_paper_ids)
            || pg_temp.pred('mock_attempts', 'learner_email', seed_emails)
            || pg_temp.pred('mock_attempts', 'learner_id', seed_learner_ids)
        );
    end if;
end $$;

-- ============================================================================
-- 2. PURGE SEEDED CURRICULUM (notes, questions, chapters, subjects) FROM 004
-- ============================================================================

do $$
declare
    seed_question_ids text[] := array[
        'qa-pct-1', 'qa-pct-2', 'qa-pl-2', 'qa-tw-1', 'qa-ratio-1',
        'gi-syl-1', 'gi-code-1', 'gi-series-1',
        'en-syn-1', 'en-idiom-1', 'en-error-1',
        'ga-polity-1', 'ga-geo-2', 'ga-science-1',
        'hi-muh-1'
    ];
    seed_chapter_ids text[] := array[
        'maths-percentages', 'maths-profit-loss', 'maths-time-work', 'maths-ratio-proportion', 'maths-averages',
        'reasoning-syllogisms', 'reasoning-coding-decoding', 'reasoning-number-series', 'reasoning-blood-relations', 'reasoning-direction-sense',
        'english-synonyms', 'english-idioms', 'english-spotting-errors', 'english-fill-blanks', 'english-one-word',
        'gk-indian-polity', 'gk-geography', 'gk-modern-history', 'gk-general-science', 'gk-static-gk',
        'hindi-muhavare', 'hindi-paryayvachi', 'hindi-vakya-shuddhi', 'hindi-sandhi', 'hindi-samas'
    ];
    seed_subject_ids text[] := array['maths', 'reasoning', 'english', 'gk', 'hindi'];
begin
    if to_regclass('public.chapter_notes') is not null then
        perform pg_temp.purge('chapter_notes',
            pg_temp.pred('chapter_notes', 'chapter_id', seed_chapter_ids)
            || pg_temp.pred('chapter_notes', 'subject_id', seed_subject_ids)
        );
    end if;

    if to_regclass('public.questions') is not null then
        perform pg_temp.purge('questions',
            pg_temp.pred('questions', 'id', seed_question_ids)
            || pg_temp.pred('questions', 'chapter_id', seed_chapter_ids)
            || pg_temp.pred('questions', 'subject_id', seed_subject_ids)
        );
    end if;

    if to_regclass('public.chapters') is not null then
        perform pg_temp.purge('chapters',
            pg_temp.pred('chapters', 'id', seed_chapter_ids)
            || pg_temp.pred('chapters', 'subject_id', seed_subject_ids)
        );
    end if;

    if to_regclass('public.subjects') is not null then
        perform pg_temp.purge('subjects',
            pg_temp.pred('subjects', 'id', seed_subject_ids)
        );
    end if;
end $$;

-- ============================================================================
-- 3. PURGE SEEDED MOCK PAPERS (004) AND EXAM TRACKS (008)
-- ============================================================================

do $$
declare
    seed_paper_ids text[] := array[
        'mock-03', 'mock-04', 'mini-06',
        'quant-sec-07', 'reasoning-sec-06', 'english-sec-07',
        'chsl-mini-01', 'gd-mini-01', 'rrb-ntpc-01', 'ibps-po-01'
    ];
    seed_exam_ids text[] := array['SSC CGL', 'SSC CHSL', 'SSC GD', 'Railways', 'Banking'];
begin
    if to_regclass('public.mock_tests') is not null then
        perform pg_temp.purge('mock_tests',
            pg_temp.pred('mock_tests', 'id', seed_paper_ids)
        );
    end if;

    if to_regclass('public.exams') is not null then
        perform pg_temp.purge('exams',
            pg_temp.pred('exams', 'id', seed_exam_ids)
        );
    end if;
end $$;

-- ============================================================================
-- 4. PURGE SEEDED COMMERCE / CMS / AUDIT / METRICS ROWS
-- ============================================================================

do $$
begin
    if to_regclass('public.plans') is not null then
        perform pg_temp.purge('plans',
            pg_temp.pred('plans', 'id', array['free', 'pro'])
        );
    end if;

    if to_regclass('public.coupons') is not null then
        perform pg_temp.purge('coupons',
            pg_temp.pred('coupons', 'id', array['C-01', 'C-02', 'C-03'])
            || pg_temp.pred('coupons', 'code', array['WELCOME50', 'PROLAUNCH', 'EXAMPREP40'])
        );
    end if;

    if to_regclass('public.announcements') is not null then
        perform pg_temp.purge('announcements',
            pg_temp.pred('announcements', 'id', array['A-01', 'A-02', 'A-03', 'A-10', 'A-11'])
        );
    end if;

    if to_regclass('public.activity_logs') is not null then
        perform pg_temp.purge('activity_logs',
            pg_temp.pred('activity_logs', 'id', array['ACT-01', 'ACT-02', 'ACT-03', 'ACT-04', 'ACT-05', 'ACT-06', 'E-1', 'E-2', 'E-3'])
            || pg_temp.pred('activity_logs', 'actor', array['Neha Kulkarni', 'Rohan Verma', 'System'])
        );
    end if;

    -- daily_metrics was only ever populated by the 004 bootstrap seed (no runtime writer),
    -- so every remaining row is sample analytics.
    if to_regclass('public.daily_metrics') is not null then
        execute 'delete from public.daily_metrics';
    end if;
end $$;

-- ============================================================================
-- 5. PURGE DUMMY LEARNER ACCOUNTS (004/006) AND THEIR AUTH ROWS
-- ============================================================================

do $$
declare
    seed_learner_ids text[] := array['L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046'];
    seed_emails text[] := array[
        'test@gmail.com',
        'aarav.sharma@example.com', 'meera.patil@example.com', 'riya.shah@example.com',
        'kabir.nair@example.com', 'ananya.deshmukh@example.com', 'vihaan.iyer@example.com'
    ];
    seed_usernames text[] := array[
        'test', 'aarav.sharma', 'meera.patil', 'riya.shah',
        'kabir.nair', 'ananya.deshmukh', 'vihaan.iyer'
    ];
    v_sql text;
begin
    -- learner_sessions references learners/password_directory through cascades, but rows can
    -- also exist for the demo usernames alone; remove them explicitly when columns allow it.
    if to_regclass('public.learner_sessions') is not null then
        perform pg_temp.purge('learner_sessions',
            pg_temp.pred('learner_sessions', 'learner_id', seed_learner_ids)
            || pg_temp.pred('learner_sessions', 'username', seed_usernames)
            || pg_temp.pred('learner_sessions', 'learner_email', seed_emails)
        );
    end if;

    if to_regclass('public.password_directory') is not null then
        perform pg_temp.purge('password_directory',
            pg_temp.pred('password_directory', 'learner_id', seed_learner_ids)
            || pg_temp.pred('password_directory', 'username', seed_usernames)
            || pg_temp.pred('password_directory', 'email', seed_emails)
        );
    end if;

    if to_regclass('public.learners') is not null then
        perform pg_temp.purge('learners',
            pg_temp.pred('learners', 'id', seed_learner_ids)
            || pg_temp.pred('learners', 'email', seed_emails)
        );

        -- Any leftover example.com inboxes are sample records too.
        if pg_temp.has_column('learners', 'email') then
            v_sql := 'delete from public.learners where lower(email) like ''%@example.com''';
            execute v_sql;
        end if;
    end if;
end $$;

-- ============================================================================
-- 6. REMOVE HARDCODED EXAM DEFAULT ON learners.preferred_exam
-- ============================================================================

do $$
begin
    if to_regclass('public.learners') is not null then
        -- 008 already drops this, but older databases may still carry the seeded check.
        execute 'alter table public.learners drop constraint if exists learners_preferred_exam_check';

        if pg_temp.has_column('learners', 'preferred_exam') then
            execute 'alter table public.learners alter column preferred_exam set default ''''';
        end if;
    end if;
end $$;

commit;
