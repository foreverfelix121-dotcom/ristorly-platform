-- Phase 3: guest ordering foundation.
-- Anonymous customers can order without creating a Ristorly account.
-- Table identity comes from a random table QR token, never an editable table number.
-- Prices are recalculated on the server and copied into immutable order-item snapshots.

create table public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete restrict,
  branch_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  qr_token text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 32),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id),
  foreign key (branch_id, restaurant_id) references public.branches(id, restaurant_id)
);

create index restaurant_tables_branch_idx
  on public.restaurant_tables (restaurant_id, branch_id, sort_order)
  where deleted_at is null;

create trigger restaurant_tables_updated before update on public.restaurant_tables
  for each row execute function public.set_updated_at();

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete restrict,
  branch_id uuid not null,
  table_id uuid,
  order_reference text not null,
  idempotency_key uuid not null,
  order_type text not null check (order_type in ('table', 'takeaway', 'delivery')),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled')),
  payment_method text not null check (payment_method in ('cash', 'mobile_money')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 120),
  customer_phone text check (customer_phone is null or char_length(customer_phone) between 7 and 30),
  delivery_address text check (delivery_address is null or char_length(delivery_address) <= 1000),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  subtotal_amount bigint not null default 0 check (subtotal_amount >= 0),
  total_amount bigint not null default 0 check (total_amount >= 0),
  customer_note text check (customer_note is null or char_length(customer_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id),
  unique (restaurant_id, order_reference),
  unique (restaurant_id, idempotency_key),
  foreign key (branch_id, restaurant_id) references public.branches(id, restaurant_id),
  foreign key (table_id, restaurant_id) references public.restaurant_tables(id, restaurant_id),
  check (
    (order_type = 'table' and table_id is not null and delivery_address is null)
    or (order_type = 'takeaway' and table_id is null and delivery_address is null)
    or (order_type = 'delivery' and table_id is null and delivery_address is not null)
  )
);

create index orders_branch_created_idx on public.orders (restaurant_id, branch_id, created_at desc);
create index orders_status_idx on public.orders (restaurant_id, status, created_at desc);

create trigger orders_updated before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete restrict,
  order_id uuid not null,
  menu_item_id uuid,
  item_name text not null check (char_length(item_name) between 1 and 120),
  quantity integer not null check (quantity between 1 and 50),
  unit_price_amount integer not null check (unit_price_amount >= 0),
  addons_total_amount integer not null default 0 check (addons_total_amount >= 0),
  line_total_amount bigint not null check (line_total_amount >= 0),
  selected_variant jsonb,
  selected_addons jsonb not null default '[]'::jsonb check (jsonb_typeof(selected_addons) = 'array'),
  item_note text check (item_note is null or char_length(item_note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (order_id, restaurant_id) references public.orders(id, restaurant_id) on delete restrict
);
create index order_items_order_idx on public.order_items (order_id);

alter table public.restaurant_tables enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Staff can read only branches they are authorized to access.
-- No direct client INSERT/UPDATE grants are given on orders or order_items.
grant select on public.restaurant_tables, public.orders, public.order_items to authenticated;
grant insert (restaurant_id, branch_id, name, sort_order) on public.restaurant_tables to authenticated;
grant update (name, sort_order, is_active, deleted_at) on public.restaurant_tables to authenticated;

create policy restaurant_tables_select_members on public.restaurant_tables for select to authenticated
  using (public.can_access_branch(restaurant_id, branch_id));
create policy restaurant_tables_insert_managers on public.restaurant_tables for insert to authenticated
  with check (
    public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[])
    and public.can_access_branch(restaurant_id, branch_id)
  );
create policy restaurant_tables_update_managers on public.restaurant_tables for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));

create policy orders_select_members on public.orders for select to authenticated
  using (public.can_access_branch(restaurant_id, branch_id));
create policy order_items_select_members on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and public.can_access_branch(o.restaurant_id, o.branch_id)
  ));

-- Public guest-order endpoint. The function is SECURITY DEFINER, but validates every
-- restaurant, branch, table, item, variant and add-on against server-side records.
create or replace function public.submit_guest_order(
  p_restaurant_slug text,
  p_branch_id uuid,
  p_table_token text,
  p_order_type text,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_address text,
  p_payment_method text,
  p_idempotency_key uuid,
  p_items jsonb,
  p_customer_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_restaurant public.restaurants%rowtype;
  v_branch_id uuid;
  v_table_id uuid;
  v_order_id uuid;
  v_reference text;
  v_existing public.orders%rowtype;
  v_line jsonb;
  v_item public.menu_items%rowtype;
  v_variant record;
  v_addon record;
  v_variant_id uuid;
  v_addon_id uuid;
  v_addon_ids uuid[];
  v_qty integer;
  v_unit_price integer;
  v_addons_total integer;
  v_line_total bigint;
  v_subtotal bigint := 0;
  v_snapshots jsonb := '[]'::jsonb;
  v_selected_variant jsonb;
  v_selected_addons jsonb;
  v_payment_status text;
  v_count integer := 0;
begin
  if p_restaurant_slug is null
     or p_restaurant_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     or char_length(p_restaurant_slug) > 60 then
    raise exception 'Invalid restaurant' using errcode = '22023';
  end if;

  select * into v_restaurant
  from public.restaurants r
  where r.slug = p_restaurant_slug and r.is_published
    and r.status = 'active' and r.deleted_at is null;
  if not found then
    raise exception 'Restaurant is not accepting public orders' using errcode = 'P0002';
  end if;

  if p_order_type is null or p_order_type not in ('table', 'takeaway', 'delivery') then
    raise exception 'Invalid order type' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash', 'mobile_money') then
    raise exception 'Invalid payment method' using errcode = '22023';
  end if;
  if p_idempotency_key is null then
    raise exception 'Order key is required' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then
    raise exception 'Choose between 1 and 30 menu items' using errcode = '22023';
  end if;
  if p_customer_name is null or char_length(trim(p_customer_name)) not between 1 and 120 then
    raise exception 'Enter your name' using errcode = '22023';
  end if;
  if p_order_type in ('takeaway', 'delivery')
     and (p_customer_phone is null or char_length(trim(p_customer_phone)) not between 7 and 30) then
    raise exception 'Enter a valid contact phone number' using errcode = '22023';
  end if;
  if p_order_type = 'delivery'
     and (p_delivery_address is null or char_length(trim(p_delivery_address)) not between 3 and 1000) then
    raise exception 'Enter a delivery address' using errcode = '22023';
  end if;
  if p_customer_note is not null and char_length(p_customer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;

  -- Table orders identify the table exclusively through its random QR token.
  if p_order_type = 'table' then
    if p_table_token is null or char_length(p_table_token) <> 32 then
      raise exception 'Invalid table QR code' using errcode = '22023';
    end if;
    select t.id, t.branch_id into v_table_id, v_branch_id
    from public.restaurant_tables t
    where t.restaurant_id = v_restaurant.id and t.qr_token = p_table_token
      and t.is_active and t.deleted_at is null;
    if v_table_id is null then
      raise exception 'Table QR code is invalid or inactive' using errcode = '22023';
    end if;
  else
    v_branch_id := p_branch_id;
    if v_branch_id is null or not exists (
      select 1 from public.branches b
      where b.id = v_branch_id and b.restaurant_id = v_restaurant.id and b.deleted_at is null
    ) then
      raise exception 'Choose a valid restaurant branch' using errcode = '22023';
    end if;
  end if;

  -- Retrying the same client key returns the first order, never a second order.
  select * into v_existing from public.orders o
  where o.restaurant_id = v_restaurant.id and o.idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object(
      'order_id', v_existing.id,
      'order_reference', v_existing.order_reference,
      'total_amount', v_existing.total_amount,
      'currency_code', v_existing.currency_code,
      'payment_status', v_existing.payment_status,
      'duplicate', true
    );
  end if;

  -- Re-price and snapshot all selected menu data inside this transaction.
  for v_line in select value from jsonb_array_elements(p_items) loop
    v_count := v_count + 1;
    if jsonb_typeof(v_line) <> 'object'
       or coalesce(v_line ->> 'item_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Invalid menu item' using errcode = '22023';
    end if;
    v_qty := coalesce((v_line ->> 'quantity')::integer, 0);
    if v_qty not between 1 and 50 then
      raise exception 'Invalid item quantity' using errcode = '22023';
    end if;

    select i.* into v_item
    from public.menu_items i
    join public.menu_categories c on c.id = i.category_id and c.restaurant_id = i.restaurant_id
    where i.id = (v_line ->> 'item_id')::uuid and i.restaurant_id = v_restaurant.id
      and i.is_available and i.is_published and i.archived_at is null
      and c.is_visible and c.deleted_at is null
    for share of i;
    if not found then
      raise exception 'A selected menu item is no longer available' using errcode = '22023';
    end if;

    v_unit_price := v_item.price_amount;
    v_variant_id := nullif(v_line ->> 'variant_id', '')::uuid;
    v_selected_variant := null;
    if v_variant_id is not null then
      select id, name, price_amount into v_variant
      from public.menu_item_variants
      where id = v_variant_id and item_id = v_item.id and restaurant_id = v_restaurant.id
        and is_available and deleted_at is null
      for share;
      if not found then
        raise exception 'A selected option is no longer available' using errcode = '22023';
      end if;
      v_unit_price := v_variant.price_amount;
      v_selected_variant := jsonb_build_object(
        'id', v_variant.id, 'name', v_variant.name, 'price_amount', v_variant.price_amount
      );
    end if;

    v_addons_total := 0;
    v_selected_addons := '[]'::jsonb;
    v_addon_ids := '{}'::uuid[];
    if v_line ? 'addon_ids' then
      if jsonb_typeof(v_line -> 'addon_ids') <> 'array'
         or jsonb_array_length(v_line -> 'addon_ids') > 20 then
        raise exception 'Invalid add-ons' using errcode = '22023';
      end if;
      select coalesce(array_agg((value #>> '{}')::uuid), '{}'::uuid[])
        into v_addon_ids
      from jsonb_array_elements(v_line -> 'addon_ids');
      if cardinality(v_addon_ids) <> (select count(distinct x) from unnest(v_addon_ids) x) then
        raise exception 'Duplicate add-ons are not allowed' using errcode = '22023';
      end if;

      foreach v_addon_id in array v_addon_ids loop
        select id, name, price_amount into v_addon
        from public.menu_item_addons
        where id = v_addon_id and item_id = v_item.id and restaurant_id = v_restaurant.id
          and is_available and deleted_at is null
        for share;
        if not found then
          raise exception 'A selected add-on is no longer available' using errcode = '22023';
        end if;
        v_addons_total := v_addons_total + v_addon.price_amount;
        v_selected_addons := v_selected_addons || jsonb_build_array(
          jsonb_build_object('id', v_addon.id, 'name', v_addon.name, 'price_amount', v_addon.price_amount)
        );
      end loop;
    end if;

    v_line_total := (v_unit_price::bigint + v_addons_total::bigint) * v_qty;
    v_subtotal := v_subtotal + v_line_total;
    if v_subtotal > 1000000000000 then
      raise exception 'Order total is too large' using errcode = '22023';
    end if;

    v_snapshots := v_snapshots || jsonb_build_array(jsonb_build_object(
      'menu_item_id', v_item.id,
      'item_name', v_item.name,
      'quantity', v_qty,
      'unit_price_amount', v_unit_price,
      'addons_total_amount', v_addons_total,
      'line_total_amount', v_line_total,
      'selected_variant', v_selected_variant,
      'selected_addons', v_selected_addons,
      'item_note', nullif(trim(coalesce(v_line ->> 'note', '')), '')
    ));
  end loop;

  v_reference := 'R-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_payment_status := case when p_payment_method = 'cash' then 'unpaid' else 'pending' end;

  insert into public.orders (
    restaurant_id, branch_id, table_id, order_reference, idempotency_key,
    order_type, payment_method, payment_status, customer_name, customer_phone,
    delivery_address, currency_code, subtotal_amount, total_amount, customer_note
  ) values (
    v_restaurant.id, v_branch_id, v_table_id, v_reference, p_idempotency_key,
    p_order_type, p_payment_method, v_payment_status, trim(p_customer_name),
    nullif(trim(coalesce(p_customer_phone, '')), ''),
    nullif(trim(coalesce(p_delivery_address, '')), ''),
    v_restaurant.currency_code, v_subtotal, v_subtotal,
    nullif(trim(coalesce(p_customer_note, '')), '')
  )
  on conflict (restaurant_id, idempotency_key) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    select * into v_existing from public.orders o
    where o.restaurant_id = v_restaurant.id and o.idempotency_key = p_idempotency_key;
    return jsonb_build_object(
      'order_id', v_existing.id,
      'order_reference', v_existing.order_reference,
      'total_amount', v_existing.total_amount,
      'currency_code', v_existing.currency_code,
      'payment_status', v_existing.payment_status,
      'duplicate', true
    );
  end if;

  insert into public.order_items (
    restaurant_id, order_id, menu_item_id, item_name, quantity,
    unit_price_amount, addons_total_amount, line_total_amount,
    selected_variant, selected_addons, item_note
  )
  select
    v_restaurant.id, v_order_id,
    (s.value ->> 'menu_item_id')::uuid,
    s.value ->> 'item_name',
    (s.value ->> 'quantity')::integer,
    (s.value ->> 'unit_price_amount')::integer,
    (s.value ->> 'addons_total_amount')::integer,
    (s.value ->> 'line_total_amount')::bigint,
    s.value -> 'selected_variant',
    coalesce(s.value -> 'selected_addons', '[]'::jsonb),
    nullif(s.value ->> 'item_note', '')
  from jsonb_array_elements(v_snapshots) as s(value);

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_reference', v_reference,
    'total_amount', v_subtotal,
    'currency_code', v_restaurant.currency_code,
    'payment_status', v_payment_status,
    'duplicate', false
  );
end;
$$;

revoke all on function public.submit_guest_order(text, uuid, text, text, text, text, text, text, uuid, jsonb, text) from public;
grant execute on function public.submit_guest_order(text, uuid, text, text, text, text, text, text, uuid, jsonb, text) to anon, authenticated;

comment on table public.restaurant_tables is 'Physical restaurant tables with random QR tokens for anonymous table ordering.';
comment on table public.orders is 'Guest and staff orders. All money is stored as integer minor units.';
comment on table public.order_items is 'Menu names, prices and selected options snapshotted when the order is submitted.';
comment on function public.submit_guest_order(text, uuid, text, text, text, text, text, text, uuid, jsonb, text)
  is 'Validates public guest orders, recalculates prices, and stores immutable item snapshots. Mobile Money stays pending until a verified provider callback is integrated.';
