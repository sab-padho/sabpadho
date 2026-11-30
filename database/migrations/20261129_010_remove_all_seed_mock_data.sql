-- Migration: 20261129_010_remove_all_seed_mock_data
-- Description: Purges all pre-seeded mock/demo catalog, curriculum, questions, mock tests,
--              exams, plans, coupons, announcements, dummy learners, and sample metrics
--              inserted by earlier bootstrap migrations (004 & 008) so both Admin and
--              Main SabPadho portals operate strictly on real administrator/learner DB data.

begin;

-- 1. Remove dependent learner activity referencing seeded mock items or dummy accounts
do $$
begin
    if to_regclass('public.saved_questions') is not null then
        delete from public.saved_questions
        where question_id in (
            'qa-pct-1', 'qa-pct-2', 'qa-pl-2', 'qa-tw-1', 'qa-ratio-1',
            'gi-syl-1', 'gi-code-1', 'gi-series-1',
            'en-syn-1', 'en-idiom-1', 'en-error-1',
            'ga-polity-1', 'ga-geo-2', 'ga-science-1',
            'hi-muh-1'
        )
        or learner_id in ('L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046');
    end if;

    if to_regclass('public.revision_queue') is not null then
        delete from public.revision_queue
        where question_id in (
            'qa-pct-1', 'qa-pct-2', 'qa-pl-2', 'qa-tw-1', 'qa-ratio-1',
            'gi-syl-1', 'gi-code-1', 'gi-series-1',
            'en-syn-1', 'en-idiom-1', 'en-error-1',
            'ga-polity-1', 'ga-geo-2', 'ga-science-1',
            'hi-muh-1'
        )
        or learner_id in ('L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046');
    end if;

    if to_regclass('public.practice_attempts') is not null then
        delete from public.practice_attempts
        where subject_id in ('maths', 'reasoning', 'english', 'gk', 'hindi')
           or learner_id in ('L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046');
    end if;

    if to_regclass('public.mock_attempts') is not null then
        delete from public.mock_attempts
        where paper_id in (
            'mock-03', 'mock-04', 'mini-06',
            'quant-sec-07', 'reasoning-sec-06', 'english-sec-07',
            'chsl-mini-01', 'gd-mini-01', 'rrb-ntpc-01', 'ibps-po-01'
        )
        or learner_id in ('L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046');
    end if;
end $$;

-- 2. Remove seeded chapter notes, questions, chapters, and subjects from 004
do $$
begin
    if to_regclass('public.chapter_notes') is not null then
        delete from public.chapter_notes
        where subject_id in ('maths', 'reasoning', 'english', 'gk', 'hindi');
    end if;
end $$;

delete from public.questions
where id in (
    'qa-pct-1', 'qa-pct-2', 'qa-pl-2', 'qa-tw-1', 'qa-ratio-1',
    'gi-syl-1', 'gi-code-1', 'gi-series-1',
    'en-syn-1', 'en-idiom-1', 'en-error-1',
    'ga-polity-1', 'ga-geo-2', 'ga-science-1',
    'hi-muh-1'
)
or chapter_id in (
    'maths-percentages', 'maths-profit-loss', 'maths-time-work', 'maths-ratio-proportion', 'maths-averages',
    'reasoning-syllogisms', 'reasoning-coding-decoding', 'reasoning-number-series', 'reasoning-blood-relations', 'reasoning-direction-sense',
    'english-synonyms', 'english-idioms', 'english-spotting-errors', 'english-fill-blanks', 'english-one-word',
    'gk-indian-polity', 'gk-geography', 'gk-modern-history', 'gk-general-science', 'gk-static-gk',
    'hindi-muhavare', 'hindi-paryayvachi', 'hindi-vakya-shuddhi', 'hindi-sandhi', 'hindi-samas'
)
or subject_id in ('maths', 'reasoning', 'english', 'gk', 'hindi');

delete from public.chapters
where id in (
    'maths-percentages', 'maths-profit-loss', 'maths-time-work', 'maths-ratio-proportion', 'maths-averages',
    'reasoning-syllogisms', 'reasoning-coding-decoding', 'reasoning-number-series', 'reasoning-blood-relations', 'reasoning-direction-sense',
    'english-synonyms', 'english-idioms', 'english-spotting-errors', 'english-fill-blanks', 'english-one-word',
    'gk-indian-polity', 'gk-geography', 'gk-modern-history', 'gk-general-science', 'gk-static-gk',
    'hindi-muhavare', 'hindi-paryayvachi', 'hindi-vakya-shuddhi', 'hindi-sandhi', 'hindi-samas'
)
or subject_id in ('maths', 'reasoning', 'english', 'gk', 'hindi');

delete from public.subjects
where id in ('maths', 'reasoning', 'english', 'gk', 'hindi');

-- 3. Remove seeded mock tests from 004
delete from public.mock_tests
where id in (
    'mock-03', 'mock-04', 'mini-06',
    'quant-sec-07', 'reasoning-sec-06', 'english-sec-07',
    'chsl-mini-01', 'gd-mini-01', 'rrb-ntpc-01', 'ibps-po-01'
);

-- 4. Remove seeded exams from 008
do $$
begin
    if to_regclass('public.exams') is not null then
        delete from public.exams
        where id in ('SSC CGL', 'SSC CHSL', 'SSC GD', 'Railways', 'Banking');
    end if;
end $$;

-- 5. Remove seeded plans, coupons, announcements, activity logs, metrics, and dummy learners
delete from public.plans
where id in ('free', 'pro');

delete from public.coupons
where id in ('C-01', 'C-02', 'C-03')
   or code in ('WELCOME50', 'PROLAUNCH', 'EXAMPREP40');

delete from public.announcements
where id in ('A-01', 'A-02', 'A-03');

delete from public.activity_logs
where id in ('ACT-01', 'ACT-02', 'ACT-03', 'ACT-04', 'ACT-05', 'ACT-06')
   or actor in ('Neha Kulkarni', 'Rohan Verma', 'System');

delete from public.daily_metrics;

do $$
begin
    if to_regclass('public.learner_sessions') is not null then
        delete from public.learner_sessions
        where learner_id in ('L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046')
           or username in ('test', 'aarav.sharma', 'meera.patil', 'riya.shah', 'kabir.nair', 'ananya.deshmukh', 'vihaan.iyer');
    end if;

    if to_regclass('public.password_directory') is not null then
        delete from public.password_directory
        where learner_id in ('L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046')
           or email like '%@example.com'
           or email = 'test@gmail.com';
    end if;
end $$;

delete from public.learners
where id in ('L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046')
   or email like '%@example.com'
   or email = 'test@gmail.com';

-- 6. Remove hardcoded 'SSC CGL' column default on learners.preferred_exam
alter table public.learners
    alter column preferred_exam set default '';

commit;
