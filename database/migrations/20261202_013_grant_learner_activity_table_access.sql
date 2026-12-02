-- Migration 013: Allow the learner portal to persist activity and the admin
-- console to read it through the Supabase publishable/anon client.
--
-- Migration 005 created these tables and RLS policies, but did not grant the
-- PostgREST roles table privileges. RLS policies alone do not grant SQL access,
-- so browser requests were rejected before those policies could be evaluated.

begin;

grant select, insert, update, delete on table
    public.saved_questions,
    public.revision_queue,
    public.practice_attempts,
    public.mock_attempts
to anon, authenticated;

-- Reassert the existing app-wide policy declarations in an idempotent way.
-- The learner portal uses its own app session (not a Supabase Auth JWT), so
-- ownership is scoped in the app by learner_email for now.
alter table public.saved_questions enable row level security;
alter table public.revision_queue enable row level security;
alter table public.practice_attempts enable row level security;
alter table public.mock_attempts enable row level security;

drop policy if exists "Public access saved_questions" on public.saved_questions;
create policy "Public access saved_questions"
    on public.saved_questions for all to anon, authenticated
    using (true) with check (true);

drop policy if exists "Public access revision_queue" on public.revision_queue;
create policy "Public access revision_queue"
    on public.revision_queue for all to anon, authenticated
    using (true) with check (true);

drop policy if exists "Public access practice_attempts" on public.practice_attempts;
create policy "Public access practice_attempts"
    on public.practice_attempts for all to anon, authenticated
    using (true) with check (true);

drop policy if exists "Public access mock_attempts" on public.mock_attempts;
create policy "Public access mock_attempts"
    on public.mock_attempts for all to anon, authenticated
    using (true) with check (true);

commit;

notify pgrst, 'reload schema';
