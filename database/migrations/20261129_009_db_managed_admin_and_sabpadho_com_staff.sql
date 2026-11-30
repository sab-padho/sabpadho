-- ============================================================================
-- Migration 009: Strictly DB-Managed Admin Portal (Remove All Dummy Data),
-- Enforce username@sabpadho.com Staff Accounts, and User Password Management
-- ============================================================================

begin;

create extension if not exists pgcrypto with schema extensions;

-- ============================================================================
-- 1. ENSURE PREREQUISITE COLUMNS, TABLES & CONSTRAINTS EXIST BEFORE UPDATES
-- ============================================================================

-- Ensure mock_attempts exists (matches 005) and has an optional numeric score column
create table if not exists public.mock_attempts (
    id uuid primary key default gen_random_uuid(),
    learner_email text not null,
    paper_id text not null,
    answers jsonb not null default '{}'::jsonb,
    marked text[] not null default array[]::text[],
    submitted_at bigint not null,
    time_used_seconds integer not null default 0,
    created_at timestamptz not null default now(),
    unique (learner_email, paper_id)
);

alter table public.mock_attempts
    add column if not exists score numeric(6, 2);

-- Ensure learner username/directory/session tables exist (matches 006)
alter table public.learners
    add column if not exists username text,
    add column if not exists auth_provider text not null default 'google';

create table if not exists public.password_directory (
    username text primary key,
    learner_id text not null unique references public.learners (id) on delete cascade,
    email text not null unique,
    password_hash text,
    password_set boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.learner_sessions (
    username text primary key references public.password_directory (username) on update cascade on delete cascade,
    learner_id text not null unique references public.learners (id) on delete cascade,
    device_id text not null,
    device_label text not null default 'Browser',
    session_token text not null,
    started_at timestamptz not null default now(),
    last_seen_at timestamptz not null default now()
);

-- Allow username updates in password_directory to cascade cleanly to learner_sessions
alter table public.learner_sessions
    drop constraint if exists learner_sessions_username_fkey;

alter table public.learner_sessions
    add constraint learner_sessions_username_fkey
    foreign key (username)
    references public.password_directory (username)
    on update cascade
    on delete cascade;

-- Align chapter_notes (allow string IDs such as NOTE-... as well as UUIDs, plus bilingual fields)
alter table public.chapter_notes
    alter column id drop default;

alter table public.chapter_notes
    alter column id type text using id::text;

alter table public.chapter_notes
    alter column id set default gen_random_uuid()::text;

alter table public.chapter_notes add column if not exists title_hi text not null default '';
alter table public.chapter_notes add column if not exists summary_hi text not null default '';
alter table public.chapter_notes add column if not exists key_points_hi jsonb not null default '[]'::jsonb;
alter table public.chapter_notes add column if not exists formulas jsonb not null default '[]'::jsonb;
alter table public.chapter_notes add column if not exists is_free boolean not null default true;

-- Align mock_tests kind constraint, audit actor roles, and daily metrics columns
alter table public.mock_tests drop constraint if exists mock_tests_kind_check;
alter table public.mock_tests
    add constraint mock_tests_kind_check
    check (kind in ('Full length', 'Sectional', 'Mini', 'Previous year'));

alter table public.activity_logs add column if not exists actor_role text not null default 'staff';
alter table public.daily_metrics add column if not exists accuracy integer not null default 0;
alter table public.daily_metrics add column if not exists mock_completions integer not null default 0;
alter table public.daily_metrics add column if not exists revenue_inr integer not null default 0;

-- Grant full CRUD on exams & learners to match subjects/chapters/questions/mocks in 004
do $$
begin
    if to_regclass('public.exams') is not null then
        execute 'grant select, insert, update, delete on table public.exams to anon, authenticated';
        execute 'drop policy if exists "Public and staff access exams" on public.exams';
        execute 'create policy "Public and staff access exams" on public.exams for all to anon, authenticated using (true) with check (true)';
    end if;
end
$$;

grant select, insert, update, delete on table public.learners to anon, authenticated;
drop policy if exists "Staff manage learners" on public.learners;
create policy "Staff manage learners"
    on public.learners for all
    to anon, authenticated
    using (true)
    with check (true);

-- Update payment gateway support email to @sabpadho.com if table exists
do $$
begin
    if to_regclass('public.payment_gateway_configs') is not null then
        update public.payment_gateway_configs
        set support_email = 'support@sabpadho.com'
        where support_email = 'support@sabpadho.in';
    end if;
end
$$;

-- ============================================================================
-- 2. REMOVE ALL DUMMY / SAMPLE OPERATIONAL DATA & RECONCILE COUNTERS
-- ============================================================================
delete from public.learners
where id in ('L-1040', 'L-1041', 'L-1042', 'L-1043', 'L-1044', 'L-1045', 'L-1046')
   or lower(email) like '%@example.com'
   or lower(email) = 'test@gmail.com';

delete from public.coupons where id in ('C-01', 'C-02', 'C-03');
delete from public.announcements where id in ('A-10', 'A-11');
delete from public.activity_logs where id in ('E-1', 'E-2', 'E-3');
truncate table public.daily_metrics;

-- Reconcile denormalized counters strictly from real database rows
update public.plans p
set learners = (
    select count(*)::integer
    from public.learners l
    where lower(btrim(l.plan)) = lower(btrim(p.name))
       or (p.id = 'free' and lower(l.plan) like 'free%')
       or (p.id = 'pro' and lower(l.plan) like '%pro%')
);

update public.mock_tests m
set attempts = (
        select count(*)::integer
        from public.mock_attempts ma
        where ma.paper_id = m.id
    ),
    avg_score = coalesce((
        select round(avg(ma.score)::numeric, 2)
        from public.mock_attempts ma
        where ma.paper_id = m.id
          and ma.score is not null
    ), 0),
    submitted_on = null,
    score_label = null,
    learner_status = case when m.learner_status = 'completed' then 'available' else m.learner_status end;

update public.subjects s
set learners = (
    select count(*)::integer
    from public.learners l
    where l.preferred_exam = any(s.exams)
);

update public.chapters
set attempts = 0,
    accuracy = 0
where attempts is not null
   or accuracy is not null;

-- ============================================================================
-- 3. NORMALIZE STAFF ACCOUNTS TO username@sabpadho.com
-- ============================================================================
alter table public.admin_users add column if not exists name text not null default 'Admin User';
alter table public.admin_users add column if not exists email text;
alter table public.admin_users add column if not exists role text not null default 'super_admin';
alter table public.admin_users add column if not exists permissions jsonb not null default '["*"]'::jsonb;
alter table public.admin_users add column if not exists allowed_exams text[] not null default array['*'];
alter table public.admin_users add column if not exists must_change_password boolean not null default false;
alter table public.admin_users add column if not exists status text not null default 'Active';
alter table public.admin_users add column if not exists invited_by text;
alter table public.admin_users add column if not exists last_login_at timestamptz;
alter table public.admin_users add column if not exists updated_at timestamptz not null default now();

delete from public.admin_users where lower(username) = 'admin';

-- Remove duplicate legacy handle rows if the @sabpadho.com row already exists
delete from public.admin_users a
using public.admin_users b
where a.ctid <> b.ctid
  and position('@sabpadho.com' in lower(a.username)) = 0
  and lower(split_part(btrim(a.username), '@', 1)) || '@sabpadho.com' = lower(b.username);

-- Clear legacy @sabpadho.in emails prior to normalization to avoid unique email index collisions
update public.admin_users
set email = null
where email is not null
  and lower(email) like '%@sabpadho.in';

-- Upgrade any staff username not yet using @sabpadho.com to <handle>@sabpadho.com
update public.admin_users
set username = lower(split_part(btrim(username), '@', 1)) || '@sabpadho.com',
    updated_at = now()
where position('@sabpadho.com' in lower(username)) = 0;

-- Populate missing staff emails with their @sabpadho.com username when no conflict exists
update public.admin_users a
set email = lower(a.username)
where a.email is null
  and not exists (
      select 1
      from public.admin_users b
      where b.ctid <> a.ctid
        and lower(coalesce(b.email, '')) = lower(a.username)
  );

-- Ensure no other row blocks email = 'superadmin@sabpadho.com'
update public.admin_users
set email = null
where lower(coalesce(email, '')) = 'superadmin@sabpadho.com'
  and lower(username) <> 'superadmin@sabpadho.com';

insert into public.admin_users (
    username,
    name,
    email,
    password,
    permissionid,
    role,
    permissions,
    allowed_exams,
    must_change_password,
    status
)
values (
    'superadmin@sabpadho.com',
    'Super Admin',
    'superadmin@sabpadho.com',
    extensions.crypt('SuperAdmin@123', extensions.gen_salt('bf')),
    1,
    'super_admin',
    '["*"]'::jsonb,
    array['*'],
    false,
    'Active'
)
on conflict (username) do update
set email = coalesce(public.admin_users.email, 'superadmin@sabpadho.com'),
    role = 'super_admin',
    permissions = '["*"]'::jsonb,
    allowed_exams = array['*'],
    status = 'Active';

-- Helper to normalize any staff identifier to <handle>@sabpadho.com
create or replace function public.normalize_staff_username(p_raw text)
returns text
language sql
immutable
set search_path = ''
as $$
    select case
        when btrim(coalesce(p_raw, '')) = '' then ''
        when position('@' in btrim(p_raw)) > 0 then lower(btrim(p_raw))
        else lower(regexp_replace(btrim(p_raw), '^@+', '')) || '@sabpadho.com'
    end;
$$;

drop function if exists public.admin_login(text, text);

create or replace function public.admin_login(p_username text, p_password text)
returns table (
    username text,
    name text,
    email text,
    permissionid integer,
    role text,
    permissions jsonb,
    allowed_exams text[],
    must_change_password boolean,
    status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_ident text := public.normalize_staff_username(p_username);
    v_row public.admin_users%rowtype;
begin
    select *
    into v_row
    from public.admin_users as a
    where (lower(a.username) = v_ident or lower(coalesce(a.email, '')) = lower(btrim(p_username)))
      and a.status <> 'Suspended'
      and case
            when a.password like '$2%' then a.password = extensions.crypt(p_password, a.password)
            else a.password = p_password
          end
    limit 1;

    if not found then
        return;
    end if;

    update public.admin_users
    set last_login_at = now()
    where public.admin_users.username = v_row.username;

    return query
    select
        v_row.username,
        v_row.name,
        coalesce(v_row.email, v_row.username),
        v_row.permissionid,
        v_row.role,
        v_row.permissions,
        v_row.allowed_exams,
        v_row.must_change_password,
        v_row.status;
end;
$$;

-- Staff changing their own password (verifies current password when provided)
create or replace function public.admin_set_permanent_password(
    p_username text,
    p_current_password text,
    p_new_password text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_ident text := public.normalize_staff_username(p_username);
    v_row public.admin_users%rowtype;
begin
    if char_length(coalesce(p_new_password, '')) < 8 then
        raise exception 'Password must be at least 8 characters';
    end if;

    select *
    into v_row
    from public.admin_users as a
    where lower(a.username) = v_ident
      and a.status <> 'Suspended'
      and (
          coalesce(p_current_password, '') = ''
          or case
               when a.password like '$2%' then a.password = extensions.crypt(p_current_password, a.password)
               else a.password = p_current_password
             end
      )
    limit 1;

    if not found then
        return false;
    end if;

    update public.admin_users
    set password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
        must_change_password = false,
        status = 'Active',
        updated_at = now()
    where public.admin_users.username = v_row.username;

    return true;
end;
$$;

-- Super Admin / Staff Manager setting or resetting any staff user's password
create or replace function public.admin_set_staff_password(
    p_target_username text,
    p_new_password text,
    p_must_change boolean default false
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_target text := public.normalize_staff_username(p_target_username);
begin
    if char_length(coalesce(p_new_password, '')) < 8 then
        raise exception 'Password must be at least 8 characters';
    end if;

    update public.admin_users
    set password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
        must_change_password = coalesce(p_must_change, false),
        status = case when coalesce(p_must_change, false) then 'Invited' else 'Active' end,
        updated_at = now()
    where lower(public.admin_users.username) = v_target;

    return found;
end;
$$;

-- ============================================================================
-- 4. ADMIN LEARNER PASSWORD & PROFILE MANAGEMENT RPCS
-- ============================================================================
create or replace function public.admin_set_learner_password(
    p_learner_id text,
    p_username text,
    p_new_password text,
    p_revoke_sessions boolean default true
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_learner public.learners%rowtype;
    v_uname text := lower(regexp_replace(btrim(coalesce(p_username, '')), '^@+', ''));
    v_hash text;
begin
    if char_length(coalesce(p_new_password, '')) < 6 then
        raise exception 'Learner password must be at least 6 characters';
    end if;

    select *
    into v_learner
    from public.learners l
    where l.id = p_learner_id
       or (v_uname <> '' and lower(coalesce(l.username, '')) = v_uname)
    limit 1;

    if not found then
        return false;
    end if;

    v_uname := coalesce(nullif(lower(v_learner.username), ''), split_part(lower(v_learner.email), '@', 1));
    v_hash := extensions.crypt(p_new_password, extensions.gen_salt('bf'));

    update public.learners
    set username = v_uname,
        password_hash = v_hash
    where public.learners.id = v_learner.id;

    insert into public.password_directory (username, learner_id, email, password_hash, password_set, updated_at)
    values (v_uname, v_learner.id, lower(v_learner.email), v_hash, true, now())
    on conflict (username) do update
    set password_hash = excluded.password_hash,
        password_set = true,
        updated_at = now();

    if coalesce(p_revoke_sessions, true) then
        delete from public.learner_sessions
        where public.learner_sessions.learner_id = v_learner.id
           or lower(public.learner_sessions.username) = v_uname;
    end if;

    return true;
end;
$$;

create or replace function public.admin_update_learner_account(
    p_learner_id text,
    p_name text,
    p_username text,
    p_email text,
    p_preferred_exam text,
    p_plan text,
    p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_uname text := lower(regexp_replace(btrim(coalesce(p_username, '')), '^@+', ''));
begin
    update public.learners
    set name = coalesce(nullif(btrim(p_name), ''), public.learners.name),
        username = coalesce(nullif(v_uname, ''), public.learners.username),
        email = coalesce(nullif(lower(btrim(p_email)), ''), public.learners.email),
        preferred_exam = coalesce(nullif(btrim(p_preferred_exam), ''), public.learners.preferred_exam),
        plan = coalesce(nullif(btrim(p_plan), ''), public.learners.plan),
        status = case when p_status in ('Active', 'Invited', 'Suspended') then p_status else public.learners.status end
    where public.learners.id = p_learner_id;

    if not found then
        return false;
    end if;

    if v_uname <> '' then
        update public.password_directory
        set username = v_uname,
            email = coalesce(nullif(lower(btrim(p_email)), ''), public.password_directory.email),
            updated_at = now()
        where public.password_directory.learner_id = p_learner_id;
    end if;

    if p_status = 'Suspended' then
        delete from public.learner_sessions
        where public.learner_sessions.learner_id = p_learner_id;
    end if;

    return true;
end;
$$;

revoke all on function public.normalize_staff_username(text) from public;
grant execute on function public.normalize_staff_username(text) to anon, authenticated;

revoke all on function public.admin_login(text, text) from public;
grant execute on function public.admin_login(text, text) to anon, authenticated;

revoke all on function public.admin_set_permanent_password(text, text, text) from public;
grant execute on function public.admin_set_permanent_password(text, text, text) to anon, authenticated;

revoke all on function public.admin_set_staff_password(text, text, boolean) from public;
grant execute on function public.admin_set_staff_password(text, text, boolean) to anon, authenticated;

revoke all on function public.admin_set_learner_password(text, text, text, boolean) from public;
grant execute on function public.admin_set_learner_password(text, text, text, boolean) to anon, authenticated;

revoke all on function public.admin_update_learner_account(text, text, text, text, text, text, text) from public;
grant execute on function public.admin_update_learner_account(text, text, text, text, text, text, text) to anon, authenticated;

commit;
