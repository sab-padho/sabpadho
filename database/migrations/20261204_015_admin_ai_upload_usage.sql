-- Record metered OpenAI usage by authenticated admin and uploaded document.
begin;

create table if not exists public.admin_ai_upload_usage (
    id uuid primary key default gen_random_uuid(),
    admin_username text not null,
    admin_name text not null default '',
    admin_role text not null default 'staff',
    source_filename text not null,
    model text not null,
    extraction_mode text not null check (extraction_mode in ('questions', 'notes', 'both')),
    prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
    completion_tokens integer not null default 0 check (completion_tokens >= 0),
    total_tokens integer not null default 0 check (total_tokens >= 0),
    page_count integer not null default 0 check (page_count >= 0),
    pages_processed integer not null default 0 check (pages_processed >= 0),
    created_at timestamptz not null default now()
);

create index if not exists admin_ai_upload_usage_created_idx
    on public.admin_ai_upload_usage (created_at desc);
create index if not exists admin_ai_upload_usage_user_created_idx
    on public.admin_ai_upload_usage (admin_username, created_at desc);

alter table public.admin_ai_upload_usage enable row level security;
revoke all on table public.admin_ai_upload_usage from public, anon, authenticated;
grant all on table public.admin_ai_upload_usage to service_role;

commit;
