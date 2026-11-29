-- Migration: 20261129_006_google_username_auth_and_single_device.sql
-- Purpose:
--   1. Replace email/ID + password login with Google OAuth signup/signin and
--      username (portion before @gmail.com) + password login.
--   2. Create our own `public.password_directory` table storing usernames and
--      hashed passwords, tracking whether first-time Google signups have set
--      their password (`password_set`).
--   3. Create `public.learner_sessions` enforcing single-device login per account,
--      detecting active sessions on other devices and allowing forced takeover
--      ("Logout & continue here") or exit.

begin;

create extension if not exists pgcrypto with schema extensions;

-- ============================================================================
-- 1. ADD USERNAME COLUMN TO LEARNERS (derived from portion before @gmail.com)
-- ============================================================================
alter table public.learners
    add column if not exists username text,
    add column if not exists auth_provider text not null default 'google';

update public.learners
   set username = lower(split_part(btrim(email), '@', 1))
 where username is null or btrim(username) = '';

-- Deduplicate any hypothetical collision before adding unique index
with ranked as (
    select id,
           username,
           row_number() over (partition by lower(username) order by joined_at asc, id asc) as rn
      from public.learners
)
update public.learners l
   set username = r.username || '_' || r.rn::text
  from ranked r
 where l.id = r.id
   and r.rn > 1;

alter table public.learners
    alter column username set not null;

create unique index if not exists learners_username_lower_key
    on public.learners (lower(username));

-- ============================================================================
-- 2. PASSWORD DIRECTORY (stores @username -> password hash + password_set flag)
-- ============================================================================
create table if not exists public.password_directory (
    username text primary key,
    learner_id text not null unique references public.learners (id) on delete cascade,
    email text not null unique,
    password_hash text,
    password_set boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create unique index if not exists password_directory_username_lower_key
    on public.password_directory (lower(username));

-- Backfill existing learners into password_directory
insert into public.password_directory (username, learner_id, email, password_hash, password_set, created_at, updated_at)
select lower(l.username),
       l.id,
       lower(l.email),
       l.password_hash,
       (l.password_hash is not null and btrim(l.password_hash) <> ''),
       l.joined_at,
       now()
  from public.learners l
on conflict (username) do nothing;

-- ============================================================================
-- 3. SINGLE-DEVICE ACTIVE SESSIONS TABLE
-- ============================================================================
create table if not exists public.learner_sessions (
    username text primary key references public.password_directory (username) on delete cascade,
    learner_id text not null unique references public.learners (id) on delete cascade,
    device_id text not null,
    device_label text not null default 'Browser',
    session_token text not null,
    started_at timestamptz not null default now(),
    last_seen_at timestamptz not null default now()
);

-- ============================================================================
-- 4. SECURITY DEFINER AUTH & SINGLE-DEVICE SESSION RPCS
-- ============================================================================

-- Remove legacy email+password signup and signin functions from client access
revoke all on function public.learner_signup(text, text, text, text) from public, anon, authenticated;
revoke all on function public.learner_signin(text, text) from public, anon, authenticated;

-- 4a. Google Sign-Up / Sign-In with Single-Device Check
create or replace function public.learner_google_auth(
    p_name text,
    p_email text,
    p_mode text default 'signin',
    p_preferred_exam text default 'SSC CGL',
    p_device_id text default '',
    p_device_label text default 'Browser',
    p_force_takeover boolean default false
)
returns table (
    outcome text,
    id text,
    username text,
    name text,
    email text,
    preferred_exam text,
    plan text,
    status text,
    password_set boolean,
    session_token text,
    is_new_user boolean,
    conflict_device text,
    conflict_started_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_email text := lower(btrim(coalesce(p_email, '')));
    v_username text := lower(split_part(v_email, '@', 1));
    v_domain text := lower(split_part(v_email, '@', 2));
    v_clean_name text := coalesce(nullif(btrim(p_name), ''), initcap(replace(v_username, '.', ' ')));
    v_exam text := coalesce(nullif(btrim(p_preferred_exam), ''), 'SSC CGL');
    v_device_id text := coalesce(nullif(btrim(p_device_id), ''), 'unknown-device');
    v_device_label text := coalesce(nullif(btrim(p_device_label), ''), 'Browser');
    v_learner public.learners%rowtype;
    v_dir public.password_directory%rowtype;
    v_sess public.learner_sessions%rowtype;
    v_is_new boolean := false;
    v_new_id text;
    v_token text;
begin
    if v_username = '' or v_domain = '' then
        return query select
            'invalid_email'::text, null::text, null::text, null::text, null::text,
            null::text, null::text, null::text, false, null::text, false, null::text, null::timestamptz;
        return;
    end if;

    select * into v_learner
      from public.learners l
     where lower(l.email) = v_email or lower(l.username) = v_username
     limit 1;

    if not found then
        if lower(coalesce(p_mode, 'signin')) = 'signin' then
            return query select
                'not_found'::text, null::text, v_username, null::text, v_email,
                null::text, null::text, null::text, false, null::text, false, null::text, null::timestamptz;
            return;
        end if;

        -- Create new learner via Google signup (password not set yet)
        v_is_new := true;
        v_new_id := 'L-' || floor(1000 + random() * 9000)::int::text || '-' || substr(md5(random()::text), 1, 4);

        insert into public.learners (
            id, username, name, email, password_hash, auth_provider,
            preferred_exam, status, plan, joined_at, last_active_at
        )
        values (
            v_new_id, v_username, v_clean_name, v_email, null, 'google',
            v_exam, 'Active', 'Free plan', now(), now()
        )
        returning * into v_learner;

        insert into public.password_directory (
            username, learner_id, email, password_hash, password_set, created_at, updated_at
        )
        values (
            v_username, v_learner.id, v_email, null, false, now(), now()
        )
        returning * into v_dir;
    else
        if v_learner.status = 'Suspended' then
            return query select
                'suspended'::text, v_learner.id, v_learner.username, v_learner.name, v_learner.email,
                v_learner.preferred_exam, v_learner.plan, v_learner.status, false, null::text, false, null::text, null::timestamptz;
            return;
        end if;

        select * into v_dir
          from public.password_directory d
         where lower(d.username) = lower(v_learner.username)
         limit 1;

        if not found then
            insert into public.password_directory (
                username, learner_id, email, password_hash, password_set, created_at, updated_at
            )
            values (
                lower(v_learner.username),
                v_learner.id,
                lower(v_learner.email),
                v_learner.password_hash,
                (v_learner.password_hash is not null and btrim(v_learner.password_hash) <> ''),
                now(),
                now()
            )
            returning * into v_dir;
        end if;
    end if;

    -- Single-device check
    select * into v_sess
      from public.learner_sessions s
     where lower(s.username) = lower(v_learner.username)
     limit 1;

    if found and v_sess.device_id <> v_device_id and not coalesce(p_force_takeover, false) then
        return query select
            'session_conflict'::text,
            v_learner.id,
            v_learner.username,
            v_learner.name,
            v_learner.email,
            v_learner.preferred_exam,
            v_learner.plan,
            v_learner.status,
            v_dir.password_set,
            null::text,
            v_is_new,
            v_sess.device_label,
            v_sess.started_at;
        return;
    end if;

    v_token := encode(extensions.gen_random_bytes(24), 'hex');

    insert into public.learner_sessions (
        username, learner_id, device_id, device_label, session_token, started_at, last_seen_at
    )
    values (
        lower(v_learner.username), v_learner.id, v_device_id, v_device_label, v_token, now(), now()
    )
    on conflict (username) do update
       set device_id = excluded.device_id,
           device_label = excluded.device_label,
           session_token = excluded.session_token,
           started_at = now(),
           last_seen_at = now();

    update public.learners
       set last_active_at = now()
     where public.learners.id = v_learner.id;

    return query select
        'ok'::text,
        v_learner.id,
        v_learner.username,
        v_learner.name,
        v_learner.email,
        v_learner.preferred_exam,
        v_learner.plan,
        v_learner.status,
        v_dir.password_set,
        v_token,
        v_is_new,
        null::text,
        null::timestamptz;
end;
$$;

-- 4b. Username + Password Sign-In against Password Directory with Single-Device Check
create or replace function public.learner_signin_username(
    p_username text,
    p_password text,
    p_device_id text default '',
    p_device_label text default 'Browser',
    p_force_takeover boolean default false
)
returns table (
    outcome text,
    id text,
    username text,
    name text,
    email text,
    preferred_exam text,
    plan text,
    status text,
    password_set boolean,
    session_token text,
    conflict_device text,
    conflict_started_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_username text := lower(btrim(coalesce(p_username, '')));
    v_device_id text := coalesce(nullif(btrim(p_device_id), ''), 'unknown-device');
    v_device_label text := coalesce(nullif(btrim(p_device_label), ''), 'Browser');
    v_dir public.password_directory%rowtype;
    v_learner public.learners%rowtype;
    v_sess public.learner_sessions%rowtype;
    v_password_ok boolean := false;
    v_token text;
begin
    -- Reject email addresses: only username (portion before @gmail.com) is allowed
    if v_username = '' or position('@' in v_username) > 0 then
        return query select
            'invalid_username'::text, null::text, null::text, null::text, null::text,
            null::text, null::text, null::text, false, null::text, null::text, null::timestamptz;
        return;
    end if;

    select * into v_dir
      from public.password_directory d
     where lower(d.username) = v_username
     limit 1;

    if not found then
        return query select
            'invalid_credentials'::text, null::text, null::text, null::text, null::text,
            null::text, null::text, null::text, false, null::text, null::text, null::timestamptz;
        return;
    end if;

    if not v_dir.password_set or v_dir.password_hash is null or btrim(v_dir.password_hash) = '' then
        return query select
            'password_not_set'::text, null::text, v_dir.username, null::text, v_dir.email,
            null::text, null::text, null::text, false, null::text, null::text, null::timestamptz;
        return;
    end if;

    v_password_ok := (
        case
            when v_dir.password_hash like '$2%' then v_dir.password_hash = extensions.crypt(p_password, v_dir.password_hash)
            else v_dir.password_hash = p_password
        end
    );

    if not v_password_ok then
        return query select
            'invalid_credentials'::text, null::text, null::text, null::text, null::text,
            null::text, null::text, null::text, false, null::text, null::text, null::timestamptz;
        return;
    end if;

    select * into v_learner
      from public.learners l
     where l.id = v_dir.learner_id
     limit 1;

    if not found or v_learner.status = 'Suspended' then
        return query select
            'suspended'::text, null::text, null::text, null::text, null::text,
            null::text, null::text, null::text, false, null::text, null::text, null::timestamptz;
        return;
    end if;

    -- Single-device check
    select * into v_sess
      from public.learner_sessions s
     where lower(s.username) = v_username
     limit 1;

    if found and v_sess.device_id <> v_device_id and not coalesce(p_force_takeover, false) then
        return query select
            'session_conflict'::text,
            v_learner.id,
            v_learner.username,
            v_learner.name,
            v_learner.email,
            v_learner.preferred_exam,
            v_learner.plan,
            v_learner.status,
            v_dir.password_set,
            null::text,
            v_sess.device_label,
            v_sess.started_at;
        return;
    end if;

    v_token := encode(extensions.gen_random_bytes(24), 'hex');

    insert into public.learner_sessions (
        username, learner_id, device_id, device_label, session_token, started_at, last_seen_at
    )
    values (
        v_username, v_learner.id, v_device_id, v_device_label, v_token, now(), now()
    )
    on conflict (username) do update
       set device_id = excluded.device_id,
           device_label = excluded.device_label,
           session_token = excluded.session_token,
           started_at = now(),
           last_seen_at = now();

    update public.learners
       set last_active_at = now()
     where public.learners.id = v_learner.id;

    return query select
        'ok'::text,
        v_learner.id,
        v_learner.username,
        v_learner.name,
        v_learner.email,
        v_learner.preferred_exam,
        v_learner.plan,
        v_learner.status,
        true,
        v_token,
        null::text,
        null::timestamptz;
end;
$$;

-- 4c. Set or Update Account Password in Password Directory
create or replace function public.learner_set_password(
    p_username text,
    p_session_token text,
    p_new_password text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_username text := lower(btrim(coalesce(p_username, '')));
    v_hash text;
begin
    if v_username = '' or length(coalesce(p_new_password, '')) < 6 then
        return false;
    end if;

    if not exists (
        select 1
          from public.learner_sessions s
         where lower(s.username) = v_username
           and s.session_token = p_session_token
    ) then
        return false;
    end if;

    v_hash := extensions.crypt(p_new_password, extensions.gen_salt('bf'));

    update public.password_directory
       set password_hash = v_hash,
           password_set = true,
           updated_at = now()
     where lower(username) = v_username;

    update public.learners
       set password_hash = v_hash,
           last_active_at = now()
     where lower(username) = v_username;

    return true;
end;
$$;

-- 4d. Verify Active Device Session (detects displacement by another device)
create or replace function public.learner_verify_session(
    p_username text,
    p_session_token text
)
returns table (
    valid boolean,
    active_device_label text,
    password_set boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_username text := lower(btrim(coalesce(p_username, '')));
    v_sess public.learner_sessions%rowtype;
    v_pwd_set boolean := false;
begin
    select coalesce(d.password_set, false)
      into v_pwd_set
      from public.password_directory d
     where lower(d.username) = v_username
     limit 1;

    select * into v_sess
      from public.learner_sessions s
     where lower(s.username) = v_username
     limit 1;

    if not found then
        return query select false, 'Another device'::text, coalesce(v_pwd_set, false);
        return;
    end if;

    if v_sess.session_token = p_session_token then
        update public.learner_sessions
           set last_seen_at = now()
         where lower(username) = v_username;
        return query select true, v_sess.device_label, coalesce(v_pwd_set, false);
    else
        return query select false, v_sess.device_label, coalesce(v_pwd_set, false);
    end if;
end;
$$;

-- 4e. Sign Out Active Device Session
create or replace function public.learner_signout_session(
    p_username text,
    p_session_token text
)
returns void
language sql
security definer
set search_path = ''
as $$
    delete from public.learner_sessions
     where lower(username) = lower(btrim(p_username))
       and session_token = p_session_token;
$$;

-- ============================================================================
-- 5. RLS & PERMISSIONS FOR NEW TABLES & RPCS
-- ============================================================================
alter table public.password_directory enable row level security;
alter table public.learner_sessions enable row level security;

revoke all on table public.password_directory from public, anon, authenticated;
revoke all on table public.learner_sessions from public, anon, authenticated;

grant execute on function public.learner_google_auth(text, text, text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.learner_signin_username(text, text, text, text, boolean) to anon, authenticated;
grant execute on function public.learner_set_password(text, text, text) to anon, authenticated;
grant execute on function public.learner_verify_session(text, text) to anon, authenticated;
grant execute on function public.learner_signout_session(text, text) to anon, authenticated;

commit;
