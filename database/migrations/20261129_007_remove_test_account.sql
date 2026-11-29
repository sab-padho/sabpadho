-- Migration: 20261129_007_remove_test_account.sql
-- Purpose: Remove the seeded preview test account (L-1040 / test@gmail.com) from
--          active sessions, password directory, and learners tables.

begin;

delete from public.learner_sessions
 where learner_id = 'L-1040'
    or lower(username) = 'test';

delete from public.password_directory
 where learner_id = 'L-1040'
    or lower(email) = 'test@gmail.com';

delete from public.learners
 where id = 'L-1040'
    or lower(email) = 'test@gmail.com';

commit;
