-- Multilingual foundation: language registry, user/restaurant language settings,
-- and owner-managed content translations (restaurant now; menu entities later).

create table public.languages (
  code text primary key check (code ~ '^[a-z]{2,3}$'),
  name text not null,
  native_name text not null,
  is_active boolean not null default true,
  is_default boolean not null default false,
  reviewed boolean not null default false, -- true once a fluent speaker has reviewed the UI strings
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index languages_one_default on public.languages (is_default) where is_default;

insert into public.languages (code, name, native_name, is_default, reviewed, sort_order) values
  ('en', 'English', 'English', true, true, 1),
  ('lg', 'Luganda', 'Oluganda', false, false, 2),
  ('sw', 'Swahili', 'Kiswahili', false, false, 3);

alter table public.profiles add column locale text not null default 'en' references public.languages (code);
alter table public.restaurants
  add column default_locale text not null default 'en' references public.languages (code),
  add column enabled_locales text[] not null default array['en', 'lg', 'sw'],
  add constraint restaurants_default_locale_enabled check (default_locale = any (enabled_locales));

create or replace function public.validate_restaurant_locales() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from unnest(new.enabled_locales) l
    where l not in (select code from public.languages where is_active)
  ) then
    raise exception 'Unknown or inactive language' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger restaurants_validate_locales before insert or update of enabled_locales, default_locale
  on public.restaurants for each row execute function public.validate_restaurant_locales();

-- Remember the language chosen at sign-up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_locale text;
begin
  select code into v_locale from public.languages
    where code = new.raw_user_meta_data ->> 'locale' and is_active;
  insert into public.profiles (id, email, full_name, locale)
  values (new.id, new.email,
          nullif(left(trim(new.raw_user_meta_data ->> 'full_name'), 120), ''),
          coalesce(v_locale, 'en'));
  return new;
end $$;

-- Owner-entered translations. One generic table serves restaurant, categories, items,
-- variants, add-ons and promotions, so adding a language never needs a schema change.
-- Receipts snapshot the chosen text at issue time (see docs/I18N.md).
create table public.content_translations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  entity_type text not null check (entity_type in
    ('restaurant', 'menu_category', 'menu_item', 'menu_item_variant', 'menu_item_addon', 'promotion')),
  entity_id uuid not null,
  field text not null check (field in ('name', 'description')),
  locale text not null references public.languages (code),
  value text not null check (char_length(value) between 1 and 2000),
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, entity_type, entity_id, field, locale),
  check (entity_type <> 'restaurant' or entity_id = restaurant_id)
);
create index content_translations_lookup on public.content_translations (restaurant_id, entity_type, entity_id);
create trigger content_translations_updated before update on public.content_translations
  for each row execute function public.set_updated_at();
-- NOTE: when menu tables are added, add a trigger verifying entity_id belongs to restaurant_id.

grant select on public.languages to anon, authenticated;
grant select, delete on public.content_translations to authenticated;
grant insert (restaurant_id, entity_type, entity_id, field, locale, value, updated_by) on public.content_translations to authenticated;
grant update (value, updated_by) on public.content_translations to authenticated;
grant update (locale) on public.profiles to authenticated;
grant update (default_locale, enabled_locales) on public.restaurants to authenticated;

alter table public.languages enable row level security;
alter table public.content_translations enable row level security;

create policy languages_select on public.languages for select to anon, authenticated using (is_active);

create policy translations_select on public.content_translations for select to authenticated
  using (public.is_restaurant_member(restaurant_id));
create policy translations_insert on public.content_translations for insert to authenticated
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
create policy translations_update on public.content_translations for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
create policy translations_delete on public.content_translations for delete to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
