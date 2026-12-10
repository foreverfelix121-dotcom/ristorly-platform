-- Ristorly Phase 1: identity, tenancy, roles, plans/subscriptions, audit log, RLS.
-- Money convention (all phases): integer amounts + explicit currency_code. UGX has no minor unit.

create extension if not exists pgcrypto;

-- ───────── Types ─────────
create type public.restaurant_role as enum
  ('owner', 'manager', 'cashier', 'waiter', 'kitchen', 'inventory_manager');
create type public.restaurant_status as enum ('active', 'suspended', 'closed');
create type public.subscription_status as enum
  ('trialing', 'active', 'past_due', 'grace', 'expired', 'canceled');

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ───────── Identity ─────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text check (full_name is null or char_length(full_name) between 1 and 120),
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 120), ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ───────── Tenancy ─────────
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  status public.restaurant_status not null default 'active',
  currency_code char(3) not null default 'UGX',
  country_code char(2) not null default 'UG',
  timezone text not null default 'Africa/Kampala',
  phone text,
  email text,
  description text check (description is null or char_length(description) <= 1000),
  created_by uuid references public.profiles (id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger restaurants_updated before update on public.restaurants
  for each row execute function public.set_updated_at();

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  name text not null check (char_length(name) between 2 and 120),
  address_line text,
  city text,
  country_code char(2) not null default 'UG',
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  phone text,
  is_primary boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id)
);
create index branches_restaurant_idx on public.branches (restaurant_id) where deleted_at is null;
create unique index branches_one_primary on public.branches (restaurant_id)
  where is_primary and deleted_at is null;
create trigger branches_updated before update on public.branches
  for each row execute function public.set_updated_at();

-- branch_id NULL = restaurant-wide access. Non-null = limited to that branch.
create table public.restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.restaurant_role not null,
  branch_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, user_id),
  foreign key (branch_id, restaurant_id) references public.branches (id, restaurant_id)
);
create index members_user_idx on public.restaurant_members (user_id) where is_active;
create trigger members_updated before update on public.restaurant_members
  for each row execute function public.set_updated_at();

-- A restaurant must always keep at least one active owner.
create or replace function public.protect_last_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner' and old.is_active
     and (tg_op = 'DELETE' or new.role <> 'owner' or not new.is_active) then
    if not exists (
      select 1 from public.restaurant_members m
      where m.restaurant_id = old.restaurant_id and m.role = 'owner'
        and m.is_active and m.id <> old.id
    ) then
      raise exception 'A restaurant must keep at least one active owner' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger members_protect_last_owner before update or delete on public.restaurant_members
  for each row execute function public.protect_last_owner();

-- ───────── Billing (plans + current subscription) ─────────
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  price_amount integer check (price_amount is null or price_amount >= 0), -- NULL = custom pricing
  currency_code char(3) not null default 'UGX',
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  features jsonb not null default '{}'::jsonb,
  limits jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Configuration data (initial PROPOSED prices from the product spec), not demo data.
insert into public.plans (code, name, price_amount, features, limits, sort_order) values
  ('starter', 'Starter', 30000,
    '{"digital_menu":true,"qr_codes":true,"reservations":true,"receipts":true}',
    '{"branches":1,"staff":5}', 1),
  ('growth', 'Growth', 70000,
    '{"digital_menu":true,"qr_codes":true,"reservations":true,"receipts":true,"kitchen_display":true,"inventory":true}',
    '{"branches":3,"staff":15}', 2),
  ('professional', 'Professional', 150000,
    '{"digital_menu":true,"qr_codes":true,"reservations":true,"receipts":true,"kitchen_display":true,"inventory":true,"loyalty":true,"analytics":true}',
    '{"branches":10,"staff":50}', 3),
  ('enterprise', 'Enterprise', null,
    '{"everything":true,"custom_integrations":true}', '{}', 4);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null unique references public.restaurants (id) on delete restrict,
  plan_id uuid not null references public.plans (id),
  status public.subscription_status not null default 'trialing',
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  grace_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger subscriptions_updated before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ───────── Audit log (append-only) ─────────
create table public.audit_logs (
  id bigint generated always as identity primary key,
  restaurant_id uuid references public.restaurants (id) on delete restrict,
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_restaurant_idx on public.audit_logs (restaurant_id, created_at desc);

-- ───────── RLS helper functions (SECURITY DEFINER avoids policy recursion) ─────────
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

create or replace function public.is_restaurant_member(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.restaurant_members m
    where m.restaurant_id = rid and m.user_id = auth.uid() and m.is_active)
$$;

-- True only for RESTAURANT-WIDE members (branch_id is null) holding one of the roles.
-- Branch-scoped staff never receive restaurant-wide administrative rights.
create or replace function public.has_restaurant_role(rid uuid, roles public.restaurant_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.restaurant_members m
    where m.restaurant_id = rid and m.user_id = auth.uid() and m.is_active
      and m.branch_id is null and m.role = any (roles))
$$;

create or replace function public.can_access_branch(rid uuid, bid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.restaurant_members m
    where m.restaurant_id = rid and m.user_id = auth.uid() and m.is_active
      and (m.branch_id is null or m.branch_id = bid))
$$;

create or replace function public.shares_restaurant_with(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.restaurant_members a
    join public.restaurant_members b on b.restaurant_id = a.restaurant_id
    where a.user_id = auth.uid() and a.is_active and b.user_id = uid and b.is_active)
$$;

-- ───────── Privileges: deny by default, grant minimum ─────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon;

grant select on public.profiles, public.restaurants, public.branches, public.restaurant_members,
  public.plans, public.subscriptions, public.audit_logs, public.platform_admins to authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;
grant update (name, phone, email, description, timezone) on public.restaurants to authenticated;
grant insert (restaurant_id, name, address_line, city, latitude, longitude, phone) on public.branches to authenticated;
grant update (name, address_line, city, latitude, longitude, phone, deleted_at) on public.branches to authenticated;
grant update (role, branch_id, is_active) on public.restaurant_members to authenticated;

grant execute on function public.is_platform_admin(), public.is_restaurant_member(uuid),
  public.has_restaurant_role(uuid, public.restaurant_role[]), public.can_access_branch(uuid, uuid),
  public.shares_restaurant_with(uuid) to authenticated;

-- ───────── Row Level Security ─────────
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.restaurants enable row level security;
alter table public.branches enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.audit_logs enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_restaurant_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy platform_admins_select_self on public.platform_admins for select to authenticated
  using (user_id = auth.uid());

create policy restaurants_select on public.restaurants for select to authenticated
  using (public.is_restaurant_member(id) or public.is_platform_admin());
create policy restaurants_update on public.restaurants for update to authenticated
  using (public.has_restaurant_role(id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(id, array['owner', 'manager']::public.restaurant_role[]));

create policy branches_select on public.branches for select to authenticated
  using (public.can_access_branch(restaurant_id, id));
create policy branches_insert on public.branches for insert to authenticated
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
create policy branches_update on public.branches for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));

-- Owners/managers see the whole roster; everyone else sees only their own membership.
create policy members_select on public.restaurant_members for select to authenticated
  using (user_id = auth.uid()
    or public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
create policy members_update on public.restaurant_members for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner']::public.restaurant_role[]));

create policy plans_select on public.plans for select to authenticated using (is_active);

create policy subscriptions_select on public.subscriptions for select to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));

create policy audit_logs_select on public.audit_logs for select to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));

-- ───────── Atomic onboarding ─────────
-- The ONLY way a client creates a tenant. Runs as definer so restaurant, branch, owner
-- membership, trial subscription and audit entry succeed or fail together.
create or replace function public.create_restaurant(
  p_name text, p_slug text, p_phone text default null, p_city text default null,
  p_address text default null, p_branch_name text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_slug text := lower(trim(p_slug));
  v_rid uuid;
  v_bid uuid;
  v_plan uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if v_slug in ('admin','api','app','auth','dashboard','login','register','onboarding','ristorly',
                'support','www','settings','static','assets','menu','order','pay') then
    raise exception 'This web address is reserved' using errcode = '22023';
  end if;
  -- Abuse guard: cap restaurants owned per user.
  if (select count(*) from public.restaurant_members
      where user_id = v_uid and role = 'owner') >= 5 then
    raise exception 'Restaurant limit reached for this account' using errcode = '54000';
  end if;

  select id into v_plan from public.plans where code = 'starter' and is_active;
  if v_plan is null then raise exception 'Starter plan is not configured'; end if;

  insert into public.restaurants (name, slug, phone, created_by)
  values (trim(p_name), v_slug, nullif(trim(p_phone), ''), v_uid)
  returning id into v_rid;

  insert into public.branches (restaurant_id, name, address_line, city, phone, is_primary)
  values (v_rid, coalesce(nullif(trim(p_branch_name), ''), 'Main branch'),
          nullif(trim(p_address), ''), nullif(trim(p_city), ''), nullif(trim(p_phone), ''), true)
  returning id into v_bid;

  insert into public.restaurant_members (restaurant_id, user_id, role) values (v_rid, v_uid, 'owner');

  insert into public.subscriptions (restaurant_id, plan_id, status, trial_ends_at,
                                    current_period_start, current_period_end)
  values (v_rid, v_plan, 'trialing', now() + interval '14 days', now(), now() + interval '14 days');

  insert into public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
  values (v_rid, v_uid, 'restaurant.created', 'restaurant', v_rid,
          jsonb_build_object('slug', v_slug, 'primary_branch_id', v_bid));

  return v_rid;
end $$;
revoke all on function public.create_restaurant(text, text, text, text, text, text) from public, anon;
grant execute on function public.create_restaurant(text, text, text, text, text, text) to authenticated;
