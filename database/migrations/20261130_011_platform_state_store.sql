-- Durable storage for the platform API (staff accounts, sessions, catalogue,
-- learner credentials, Razorpay configuration).
--
-- The API handlers in packages/shared/server keep their state as one JSON
-- document per key. In development that document lives in .cache/; on a
-- serverless host the filesystem is ephemeral, so it is stored here instead.
--
-- Access is server-side only: the handlers authenticate with the Supabase
-- service role key (SUPABASE_SERVICE_ROLE_KEY, never a VITE_ variable). RLS is
-- enabled with no policies, so anon/authenticated clients cannot read the
-- document — it contains password hashes and session tokens.

create table if not exists public.platform_state (
    key text primary key,
    value jsonb not null,
    updated_at timestamptz not null default now()
);

alter table public.platform_state enable row level security;

revoke all on public.platform_state from anon, authenticated;

comment on table public.platform_state is
    'Server-only JSON state for the SabPadho platform API (see packages/shared/server/stateStore.mjs).';
