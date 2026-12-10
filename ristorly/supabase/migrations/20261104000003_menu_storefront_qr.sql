-- Phase 2: storefront publishing, menu (categories/items/variants/add-ons), public read access,
-- QR branch tokens, menu image storage. Money = integer minor units + ISO currency code.

-- ───────── Storefront columns ─────────
alter table public.restaurants
  add column is_published boolean not null default false,
  add column whatsapp_number text check (whatsapp_number is null or whatsapp_number ~ '^\+[1-9][0-9]{7,14}$'),
  add column opening_hours jsonb check (opening_hours is null or jsonb_typeof(opening_hours) = 'object'),
  add column logo_path text,
  add column cover_path text,
  add constraint restaurants_logo_owned check (logo_path is null or logo_path like id::text || '/%'),
  add constraint restaurants_cover_owned check (cover_path is null or cover_path like id::text || '/%');

-- Branch QR token: appears in branch-specific QR URLs (/r/<slug>?b=<token>). Rotating it never changes /r/<slug>.
alter table public.branches
  add column qr_token text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) unique;

-- ───────── Menu tables ─────────
create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  name text not null check (char_length(name) between 1 and 80),
  description text check (description is null or char_length(description) <= 300),
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id)
);
create index menu_categories_order on public.menu_categories (restaurant_id, sort_order) where deleted_at is null;

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  category_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  price_amount integer not null check (price_amount between 0 and 1000000000),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  image_path text,
  is_available boolean not null default true,
  unavailable_until timestamptz,
  is_published boolean not null default true,
  is_featured boolean not null default false,
  is_popular boolean not null default false,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id),
  foreign key (category_id, restaurant_id) references public.menu_categories (id, restaurant_id),
  constraint menu_items_image_owned check (image_path is null or image_path like restaurant_id::text || '/%')
);
create index menu_items_order on public.menu_items (restaurant_id, category_id, sort_order) where archived_at is null;

create table public.menu_item_variants (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  item_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  price_amount integer not null check (price_amount between 0 and 1000000000), -- full price of this variant
  is_available boolean not null default true,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id),
  foreign key (item_id, restaurant_id) references public.menu_items (id, restaurant_id)
);
create index menu_item_variants_item on public.menu_item_variants (item_id) where deleted_at is null;

create table public.menu_item_addons (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  item_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  price_amount integer not null check (price_amount between 0 and 1000000000), -- extra charged on top
  is_available boolean not null default true,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id),
  foreign key (item_id, restaurant_id) references public.menu_items (id, restaurant_id)
);
create index menu_item_addons_item on public.menu_item_addons (item_id) where deleted_at is null;

create trigger menu_categories_updated before update on public.menu_categories for each row execute function public.set_updated_at();
create trigger menu_items_updated before update on public.menu_items for each row execute function public.set_updated_at();
create trigger menu_item_variants_updated before update on public.menu_item_variants for each row execute function public.set_updated_at();
create trigger menu_item_addons_updated before update on public.menu_item_addons for each row execute function public.set_updated_at();

-- ───────── Public-visibility helpers (SECURITY DEFINER: no RLS recursion, no data returned) ─────────
create or replace function public.is_public_restaurant(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.restaurants r
    where r.id = rid and r.is_published and r.status = 'active' and r.deleted_at is null)
$$;

create or replace function public.is_public_menu_item(iid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.menu_items i
    join public.menu_categories c on c.id = i.category_id and c.restaurant_id = i.restaurant_id
    where i.id = iid and i.is_published and i.archived_at is null
      and c.is_visible and c.deleted_at is null and public.is_public_restaurant(i.restaurant_id))
$$;

create or replace function public.is_public_translation(etype text, eid uuid, rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case etype
    when 'restaurant' then eid = rid and public.is_public_restaurant(rid)
    when 'menu_category' then public.is_public_restaurant(rid) and exists (
      select 1 from public.menu_categories c
      where c.id = eid and c.restaurant_id = rid and c.is_visible and c.deleted_at is null)
    when 'menu_item' then public.is_public_menu_item(eid)
    when 'menu_item_variant' then exists (
      select 1 from public.menu_item_variants v where v.id = eid and v.deleted_at is null and public.is_public_menu_item(v.item_id))
    when 'menu_item_addon' then exists (
      select 1 from public.menu_item_addons a where a.id = eid and a.deleted_at is null and public.is_public_menu_item(a.item_id))
    else false end
$$;

-- Translations must target an entity that belongs to the same restaurant.
create or replace function public.validate_translation_entity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  ok := case new.entity_type
    when 'restaurant' then new.entity_id = new.restaurant_id
    when 'menu_category' then exists (select 1 from public.menu_categories where id = new.entity_id and restaurant_id = new.restaurant_id)
    when 'menu_item' then exists (select 1 from public.menu_items where id = new.entity_id and restaurant_id = new.restaurant_id)
    when 'menu_item_variant' then exists (select 1 from public.menu_item_variants where id = new.entity_id and restaurant_id = new.restaurant_id)
    when 'menu_item_addon' then exists (select 1 from public.menu_item_addons where id = new.entity_id and restaurant_id = new.restaurant_id)
    else false end;
  if not ok then
    raise exception 'Translation target does not belong to this restaurant' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger content_translations_validate before insert or update of entity_type, entity_id, restaurant_id
  on public.content_translations for each row execute function public.validate_translation_entity();

-- ───────── Privileges ─────────
grant select on public.menu_categories, public.menu_items, public.menu_item_variants, public.menu_item_addons to authenticated;
grant insert (restaurant_id, name, description, sort_order, is_visible) on public.menu_categories to authenticated;
grant update (name, description, sort_order, is_visible, deleted_at) on public.menu_categories to authenticated;
grant update (is_available, unavailable_until, is_published, is_featured, is_popular, sort_order, archived_at) on public.menu_items to authenticated;
-- Items, variants and add-ons are created/edited only through save_menu_item() below.

grant update (whatsapp_number, opening_hours, logo_path, cover_path, is_published) on public.restaurants to authenticated;

-- Anonymous visitors: column-level, published data only (rows filtered by the policies below).
grant select (id, name, slug, description, phone, email, whatsapp_number, opening_hours, logo_path, cover_path,
              timezone, currency_code, default_locale, enabled_locales, is_published, status, deleted_at)
  on public.restaurants to anon;
grant select (id, restaurant_id, name, address_line, city, latitude, longitude, phone, is_primary, qr_token, deleted_at)
  on public.branches to anon;
grant select (id, restaurant_id, name, description, sort_order, is_visible, deleted_at) on public.menu_categories to anon;
grant select (id, restaurant_id, category_id, name, description, price_amount, currency_code, image_path, is_available,
              unavailable_until, is_published, is_featured, is_popular, sort_order, archived_at) on public.menu_items to anon;
grant select (id, restaurant_id, item_id, name, price_amount, is_available, sort_order, deleted_at) on public.menu_item_variants to anon;
grant select (id, restaurant_id, item_id, name, price_amount, is_available, sort_order, deleted_at) on public.menu_item_addons to anon;
grant select (restaurant_id, entity_type, entity_id, field, locale, value) on public.content_translations to anon;
grant execute on function public.is_public_restaurant(uuid), public.is_public_menu_item(uuid),
  public.is_public_translation(text, uuid, uuid) to anon, authenticated;

-- ───────── RLS ─────────
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_item_variants enable row level security;
alter table public.menu_item_addons enable row level security;

-- Public (anon + signed-in visitors): only published data of active restaurants.
create policy restaurants_select_public on public.restaurants for select to anon, authenticated
  using (is_published and status = 'active' and deleted_at is null);
create policy branches_select_public on public.branches for select to anon, authenticated
  using (deleted_at is null and public.is_public_restaurant(restaurant_id));
create policy categories_select_public on public.menu_categories for select to anon, authenticated
  using (is_visible and deleted_at is null and public.is_public_restaurant(restaurant_id));
create policy items_select_public on public.menu_items for select to anon, authenticated
  using (public.is_public_menu_item(id));
create policy variants_select_public on public.menu_item_variants for select to anon, authenticated
  using (deleted_at is null and public.is_public_menu_item(item_id));
create policy addons_select_public on public.menu_item_addons for select to anon, authenticated
  using (deleted_at is null and public.is_public_menu_item(item_id));
create policy translations_select_public on public.content_translations for select to anon, authenticated
  using (public.is_public_translation(entity_type, entity_id, restaurant_id));

-- Staff: every active member can read their restaurant's menu; only restaurant-wide owner/manager can write.
create policy categories_select_members on public.menu_categories for select to authenticated using (public.is_restaurant_member(restaurant_id));
create policy items_select_members on public.menu_items for select to authenticated using (public.is_restaurant_member(restaurant_id));
create policy variants_select_members on public.menu_item_variants for select to authenticated using (public.is_restaurant_member(restaurant_id));
create policy addons_select_members on public.menu_item_addons for select to authenticated using (public.is_restaurant_member(restaurant_id));

create policy categories_insert on public.menu_categories for insert to authenticated
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
create policy categories_update on public.menu_categories for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
create policy items_update on public.menu_items for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));

-- ───────── Atomic menu item save (item + variants + add-ons) ─────────
create or replace function public.save_menu_item(p_restaurant uuid, p_item jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := nullif(p_item ->> 'id', '')::uuid;
  v_cat uuid := nullif(p_item ->> 'category_id', '')::uuid;
  v_name text := trim(p_item ->> 'name');
  v_desc text := nullif(trim(coalesce(p_item ->> 'description', '')), '');
  v_price integer := (p_item ->> 'price_amount')::integer;
  v_cur text := upper(coalesce(p_item ->> 'currency_code', ''));
  v_image text := nullif(p_item ->> 'image_path', '');
  e jsonb;
  v_child uuid;
  v_keep uuid[];
  v_pos integer;
begin
  if v_uid is null or not public.has_restaurant_role(p_restaurant, array['owner', 'manager']::public.restaurant_role[]) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 120 then raise exception 'Invalid name' using errcode = '22023'; end if;
  if v_price is null or v_price < 0 or v_price > 1000000000 then raise exception 'Invalid price' using errcode = '22023'; end if;
  if v_cur !~ '^[A-Z]{3}$' then raise exception 'Invalid currency' using errcode = '22023'; end if;
  if v_image is not null and v_image not like p_restaurant::text || '/%' then raise exception 'Invalid image' using errcode = '22023'; end if;
  if not exists (select 1 from public.menu_categories where id = v_cat and restaurant_id = p_restaurant and deleted_at is null) then
    raise exception 'Unknown category' using errcode = '22023';
  end if;
  if jsonb_array_length(coalesce(p_item -> 'variants', '[]'::jsonb)) > 20
     or jsonb_array_length(coalesce(p_item -> 'addons', '[]'::jsonb)) > 30 then
    raise exception 'Too many variants or add-ons' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.menu_items (restaurant_id, category_id, name, description, price_amount, currency_code, image_path,
        is_available, is_published, is_featured, is_popular, sort_order)
    values (p_restaurant, v_cat, v_name, v_desc, v_price, v_cur, v_image,
        coalesce((p_item ->> 'is_available')::boolean, true), coalesce((p_item ->> 'is_published')::boolean, true),
        coalesce((p_item ->> 'is_featured')::boolean, false), coalesce((p_item ->> 'is_popular')::boolean, false),
        coalesce((select max(sort_order) + 1 from public.menu_items where restaurant_id = p_restaurant and category_id = v_cat), 0))
    returning id into v_id;
  else
    update public.menu_items set category_id = v_cat, name = v_name, description = v_desc, price_amount = v_price,
        currency_code = v_cur, image_path = v_image,
        is_published = coalesce((p_item ->> 'is_published')::boolean, is_published),
        is_featured = coalesce((p_item ->> 'is_featured')::boolean, is_featured),
        is_popular = coalesce((p_item ->> 'is_popular')::boolean, is_popular)
      where id = v_id and restaurant_id = p_restaurant and archived_at is null;
    if not found then raise exception 'Unknown item' using errcode = '22023'; end if;
  end if;

  -- Variants: sync (soft-delete the ones no longer submitted)
  v_keep := '{}'; v_pos := 0;
  for e in select * from jsonb_array_elements(coalesce(p_item -> 'variants', '[]'::jsonb)) loop
    if coalesce(char_length(trim(e ->> 'name')), 0) not between 1 and 80 or coalesce((e ->> 'price_amount')::integer, -1) not between 0 and 1000000000 then
      raise exception 'Invalid variant' using errcode = '22023';
    end if;
    v_child := nullif(e ->> 'id', '')::uuid;
    if v_child is null then
      insert into public.menu_item_variants (restaurant_id, item_id, name, price_amount, is_available, sort_order)
      values (p_restaurant, v_id, trim(e ->> 'name'), (e ->> 'price_amount')::integer, coalesce((e ->> 'is_available')::boolean, true), v_pos)
      returning id into v_child;
    else
      update public.menu_item_variants set name = trim(e ->> 'name'), price_amount = (e ->> 'price_amount')::integer,
          is_available = coalesce((e ->> 'is_available')::boolean, true), sort_order = v_pos
        where id = v_child and item_id = v_id and restaurant_id = p_restaurant and deleted_at is null;
      if not found then raise exception 'Unknown variant' using errcode = '22023'; end if;
    end if;
    v_keep := v_keep || v_child; v_pos := v_pos + 1;
  end loop;
  update public.menu_item_variants set deleted_at = now()
    where item_id = v_id and restaurant_id = p_restaurant and deleted_at is null and not (id = any (v_keep));

  -- Add-ons
  v_keep := '{}'; v_pos := 0;
  for e in select * from jsonb_array_elements(coalesce(p_item -> 'addons', '[]'::jsonb)) loop
    if coalesce(char_length(trim(e ->> 'name')), 0) not between 1 and 80 or coalesce((e ->> 'price_amount')::integer, -1) not between 0 and 1000000000 then
      raise exception 'Invalid add-on' using errcode = '22023';
    end if;
    v_child := nullif(e ->> 'id', '')::uuid;
    if v_child is null then
      insert into public.menu_item_addons (restaurant_id, item_id, name, price_amount, is_available, sort_order)
      values (p_restaurant, v_id, trim(e ->> 'name'), (e ->> 'price_amount')::integer, coalesce((e ->> 'is_available')::boolean, true), v_pos)
      returning id into v_child;
    else
      update public.menu_item_addons set name = trim(e ->> 'name'), price_amount = (e ->> 'price_amount')::integer,
          is_available = coalesce((e ->> 'is_available')::boolean, true), sort_order = v_pos
        where id = v_child and item_id = v_id and restaurant_id = p_restaurant and deleted_at is null;
      if not found then raise exception 'Unknown add-on' using errcode = '22023'; end if;
    end if;
    v_keep := v_keep || v_child; v_pos := v_pos + 1;
  end loop;
  update public.menu_item_addons set deleted_at = now()
    where item_id = v_id and restaurant_id = p_restaurant and deleted_at is null and not (id = any (v_keep));

  insert into public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id)
  values (p_restaurant, v_uid, 'menu_item.saved', 'menu_item', v_id);
  return v_id;
end $$;
revoke all on function public.save_menu_item(uuid, jsonb) from public, anon;
grant execute on function public.save_menu_item(uuid, jsonb) to authenticated;

-- ───────── QR token rotation (restaurant URL /r/<slug> is never affected) ─────────
create or replace function public.rotate_branch_qr(p_branch uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_rid uuid; v_token text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  select restaurant_id into v_rid from public.branches where id = p_branch and deleted_at is null;
  if v_rid is null or auth.uid() is null
     or not public.has_restaurant_role(v_rid, array['owner', 'manager']::public.restaurant_role[]) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.branches set qr_token = v_token where id = p_branch;
  insert into public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id)
  values (v_rid, auth.uid(), 'branch.qr_rotated', 'branch', p_branch);
  return v_token;
end $$;
revoke all on function public.rotate_branch_qr(uuid) from public, anon;
grant execute on function public.rotate_branch_qr(uuid) to authenticated;

-- ───────── Menu image storage ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- First path segment must be a restaurant UUID the caller administers.
create or replace function public.storage_restaurant_id(object_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when split_part(object_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(object_name, '/', 1)::uuid end
$$;
grant execute on function public.storage_restaurant_id(text) to authenticated;

create policy menu_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-images'
    and public.has_restaurant_role(public.storage_restaurant_id(name), array['owner', 'manager']::public.restaurant_role[]));
create policy menu_images_update on storage.objects for update to authenticated
  using (bucket_id = 'menu-images'
    and public.has_restaurant_role(public.storage_restaurant_id(name), array['owner', 'manager']::public.restaurant_role[]));
create policy menu_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'menu-images'
    and public.has_restaurant_role(public.storage_restaurant_id(name), array['owner', 'manager']::public.restaurant_role[]));
create policy menu_images_select_staff on storage.objects for select to authenticated
  using (bucket_id = 'menu-images' and public.is_restaurant_member(public.storage_restaurant_id(name)));
