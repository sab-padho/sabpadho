-- ============================================================================
-- Migration 008: Production Admin RBAC, Dynamic Exams & Curriculum Sync,
-- Staff Temp-Password Onboarding, and Subscriptions + Razorpay Gateway Config
-- ============================================================================

begin;

create extension if not exists pgcrypto with schema extensions;

-- ============================================================================
-- 1. EXAMS CATALOG (Dynamic exam tracks synced live with SabPadho portal)
-- ============================================================================
create table if not exists public.exams (
    id text primary key,
    label text not null,
    short_label text not null,
    tagline_en text not null default '',
    tagline_hi text not null default '',
    target_display text not null default '',
    target_date text not null default '',
    days_to_exam integer not null default 90,
    subjects text[] not null default array['maths', 'reasoning', 'english', 'gk'],
    questions_count integer not null default 100,
    duration_minutes integer not null default 60,
    sections_count integer not null default 4,
    positive_marks numeric(5, 2) not null default 2.00,
    negative_marks numeric(5, 2) not null default 0.50,
    status text not null default 'Published' check (status in ('Published', 'Draft', 'Archived')),
    sort_order integer not null default 0,
    updated_at timestamptz not null default now()
);

insert into public.exams (
    id, label, short_label, tagline_en, tagline_hi, target_display, target_date,
    days_to_exam, subjects, questions_count, duration_minutes, sections_count,
    positive_marks, negative_marks, status, sort_order
)
values
    (
        'SSC CGL',
        'SSC CGL',
        'SSC CGL',
        'Combined Graduate Level · Quant, Reasoning, English & GA',
        'कंबाइंड ग्रेजुएट लेवल · गणित, रीज़निंग, अंग्रेज़ी और सामान्य जागरूकता',
        'SSC CGL · Tier I',
        '11 March 2027',
        107,
        array['maths', 'reasoning', 'english', 'gk'],
        100, 60, 4, 2.00, 0.50, 'Published', 1
    ),
    (
        'SSC CHSL',
        'SSC CHSL',
        'SSC CHSL',
        '10+2 Higher Secondary · Quant, Reasoning, English/Hindi & GA',
        '10+2 हायर सेकेंडरी · गणित, रीज़निंग, अंग्रेज़ी/हिंदी और सामान्य जागरूकता',
        'SSC CHSL · Tier I',
        '18 April 2027',
        145,
        array['maths', 'reasoning', 'english', 'gk', 'hindi'],
        100, 60, 4, 2.00, 0.50, 'Published', 2
    ),
    (
        'SSC GD',
        'SSC GD Constable',
        'SSC GD',
        'Constable GD CBT · Elementary Maths, Reasoning, GK & Hindi/English',
        'कांस्टेबल GD · प्रारंभिक गणित, रीज़निंग, सामान्य ज्ञान और हिंदी/अंग्रेज़ी',
        'SSC GD · CBT',
        '24 February 2027',
        92,
        array['maths', 'reasoning', 'gk', 'hindi', 'english'],
        80, 60, 4, 2.00, 0.25, 'Published', 3
    ),
    (
        'Railways',
        'Railways (RRB NTPC / Group D)',
        'Railways',
        'RRB NTPC & Group D · Maths, General Intelligence & General Science/GA',
        'रेलवे RRB NTPC · गणित, तर्कशक्ति और सामान्य विज्ञान व जागरूकता',
        'RRB NTPC · CBT 1',
        '09 May 2027',
        166,
        array['maths', 'reasoning', 'gk'],
        100, 90, 3, 1.00, 0.33, 'Published', 4
    ),
    (
        'Banking',
        'Banking (IBPS / SBI PO & Clerk)',
        'Banking',
        'IBPS & SBI Prelims · Quantitative Aptitude, Reasoning & English',
        'बैंकिंग IBPS / SBI · गणित, रीज़निंग और अंग्रेज़ी भाषा',
        'IBPS PO · Prelims',
        '28 March 2027',
        124,
        array['maths', 'reasoning', 'english', 'gk'],
        100, 60, 3, 1.00, 0.25, 'Published', 5
    )
on conflict (id) do nothing;

alter table public.exams enable row level security;
drop policy if exists "Public read published exams" on public.exams;
create policy "Public read published exams"
    on public.exams for select
    to anon, authenticated
    using (status = 'Published');

-- Allow learners to select newly created custom exams without failing a hardcoded check constraint
alter table if exists public.learners
    drop constraint if exists learners_preferred_exam_check;

-- ============================================================================
-- 2. ADMIN USERS WITH RBAC, ONE-TIME TEMP PASSWORDS & SEEDED SUPER ADMIN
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

create unique index if not exists admin_users_email_lower_idx
    on public.admin_users (lower(email))
    where email is not null;

-- Remove old generic 'admin' placeholder account and seed the single Super Admin
delete from public.admin_users where lower(username) = 'admin';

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
    'superadmin',
    'Super Admin',
    'superadmin@sabpadho.in',
    extensions.crypt('SuperAdmin@123', extensions.gen_salt('bf')),
    1,
    'super_admin',
    '["*"]'::jsonb,
    array['*'],
    false,
    'Active'
)
on conflict (username) do update
set role = 'super_admin',
    permissions = '["*"]'::jsonb,
    allowed_exams = array['*'],
    status = 'Active';

create table if not exists public.admin_invite_dispatches (
    id text primary key,
    username text not null,
    email text not null,
    name text not null,
    role text not null,
    delivery_channel text not null default 'email',
    delivery_status text not null default 'sent',
    invited_by text not null,
    created_at timestamptz not null default now()
);

alter table public.admin_invite_dispatches enable row level security;
revoke all on table public.admin_invite_dispatches from public, anon, authenticated;

-- Upgrade admin_login RPC to return full RBAC profile & must_change_password state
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
    v_row public.admin_users%rowtype;
begin
    select *
    into v_row
    from public.admin_users as a
    where lower(a.username) = lower(btrim(p_username))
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
        coalesce(v_row.email, v_row.username || '@sabpadho.in'),
        v_row.permissionid,
        v_row.role,
        v_row.permissions,
        v_row.allowed_exams,
        v_row.must_change_password,
        v_row.status;
end;
$$;

-- Allow an authenticated admin (especially on first temp-password login) to set their permanent password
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
    v_row public.admin_users%rowtype;
begin
    if char_length(coalesce(p_new_password, '')) < 8 then
        raise exception 'Password must be at least 8 characters';
    end if;

    select *
    into v_row
    from public.admin_users as a
    where lower(a.username) = lower(btrim(p_username))
      and a.status <> 'Suspended'
      and case
            when a.password like '$2%' then a.password = extensions.crypt(p_current_password, a.password)
            else a.password = p_current_password
          end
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

revoke all on function public.admin_login(text, text) from public;
grant execute on function public.admin_login(text, text) to anon, authenticated;

revoke all on function public.admin_set_permanent_password(text, text, text) from public;
grant execute on function public.admin_set_permanent_password(text, text, text) to anon, authenticated;

-- ============================================================================
-- 3. FLEXIBLE SUBSCRIPTION PLANS & RAZORPAY GATEWAY CONFIGURATION
-- ============================================================================
alter table if exists public.plans drop constraint if exists plans_id_check;
alter table if exists public.plans drop constraint if exists plans_period_check;

alter table if exists public.plans add column if not exists mrp_price integer not null default 0;
alter table if exists public.plans add column if not exists razorpay_plan_id text not null default '';
alter table if exists public.plans add column if not exists exam_scope text not null default 'All Exams';
alter table if exists public.plans add column if not exists gst_inclusive boolean not null default true;
alter table if exists public.plans add column if not exists sort_order integer not null default 0;

create table if not exists public.payment_gateway_configs (
    provider text primary key default 'razorpay',
    enabled boolean not null default false,
    mode text not null default 'test' check (mode in ('test', 'live')),
    key_id text not null default '',
    key_secret text not null default '',
    webhook_secret text not null default '',
    currency text not null default 'INR',
    auto_capture boolean not null default true,
    brand_name text not null default 'SabPadho',
    checkout_description text not null default 'SabPadho Exam Prep Subscription',
    theme_color text not null default '#5b4585',
    support_email text not null default 'support@sabpadho.in',
    support_phone text not null default '',
    allowed_methods jsonb not null default '{"upi": true, "card": true, "netbanking": true, "wallet": true}'::jsonb,
    webhook_events text[] not null default array[
        'payment.captured',
        'order.paid',
        'subscription.activated',
        'subscription.charged',
        'subscription.cancelled',
        'refund.processed'
    ],
    last_verified_at timestamptz,
    updated_by text,
    updated_at timestamptz not null default now()
);

insert into public.payment_gateway_configs (provider)
values ('razorpay')
on conflict (provider) do nothing;

alter table public.payment_gateway_configs enable row level security;
revoke all on table public.payment_gateway_configs from public, anon, authenticated;

commit;
