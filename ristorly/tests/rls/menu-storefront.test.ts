/**
 * Phase 2 RLS tests (menu, public storefront, QR, translations) against a LOCAL Supabase with all migrations applied.
 * Skipped unless RLS_* env vars are set. Storage-bucket policies are NOT covered here (needs the storage service).
 */
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.RLS_SUPABASE_URL;
const anonKey = process.env.RLS_SUPABASE_ANON_KEY;
const serviceKey = process.env.RLS_SUPABASE_SERVICE_ROLE_KEY;
const suite = url && anonKey && serviceKey ? describe : describe.skip;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const PASSWORD = 'Test-password-12345';
const run = randomUUID().slice(0, 8);

suite('menu, storefront and QR (RLS)', () => {
  const admin = createClient(url!, serviceKey!, opts);
  const anon = createClient(url!, anonKey!, opts);
  let a: SupabaseClient, b: SupabaseClient, waiter: SupabaseClient, scoped: SupabaseClient;
  let ra: string, rb: string, branchA: string, branchB: string;
  let catA: string, hiddenCat: string, catB: string;
  let itemPub: string, itemDraft: string, itemInHidden: string, itemB: string;

  async function user(tag: string) {
    const email = `${tag}-${run}@test.ristorly.local`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    if (error || !data.user) throw error ?? new Error('user');
    const client = createClient(url!, anonKey!, opts);
    const s = await client.auth.signInWithPassword({ email, password: PASSWORD });
    if (s.error) throw s.error;
    return { id: data.user.id, client };
  }
  const save = (c: SupabaseClient, restaurant: string, item: Record<string, unknown>) => c.rpc('save_menu_item', { p_restaurant: restaurant, p_item: item });
  const base = (category: string, over: Record<string, unknown> = {}) => ({ category_id: category, name: 'Dish', price_amount: 12000, currency_code: 'UGX', ...over });

  beforeAll(async () => {
    const [ua, ub, uw, um] = await Promise.all([user('menu-a'), user('menu-b'), user('menu-waiter'), user('menu-scoped')]);
    a = ua.client; b = ub.client; waiter = uw.client; scoped = um.client;
    ra = (await a.rpc('create_restaurant', { p_name: 'Menu A', p_slug: `menu-a-${run}` })).data as string;
    rb = (await b.rpc('create_restaurant', { p_name: 'Menu B', p_slug: `menu-b-${run}` })).data as string;
    branchA = (await admin.from('branches').select('id').eq('restaurant_id', ra).single()).data!.id;
    branchB = (await admin.from('branches').select('id').eq('restaurant_id', rb).single()).data!.id;
    await admin.from('restaurant_members').insert({ restaurant_id: ra, user_id: uw.id, role: 'waiter' });
    const second = (await admin.from('branches').insert({ restaurant_id: ra, name: 'Second' }).select('id').single()).data!.id;
    await admin.from('restaurant_members').insert({ restaurant_id: ra, user_id: um.id, role: 'manager', branch_id: second });

    catA = (await a.from('menu_categories').insert({ restaurant_id: ra, name: 'Drinks' }).select('id').single()).data!.id;
    hiddenCat = (await a.from('menu_categories').insert({ restaurant_id: ra, name: 'Secret', is_visible: false }).select('id').single()).data!.id;
    catB = (await b.from('menu_categories').insert({ restaurant_id: rb, name: 'B cat' }).select('id').single()).data!.id;
    const mk = async (c: SupabaseClient, r: string, item: Record<string, unknown>) => {
      const res = await save(c, r, item);
      expect(res.error).toBeNull();
      return res.data as string;
    };
    itemPub = await mk(a, ra, base(catA, { name: 'Juice', variants: [{ name: 'Large', price_amount: 15000 }], addons: [{ name: 'Ice', price_amount: 500 }] }));
    itemDraft = await mk(a, ra, base(catA, { name: 'Draft', is_published: false }));
    itemInHidden = await mk(a, ra, base(hiddenCat, { name: 'In hidden category' }));
    itemB = await mk(b, rb, base(catB, { name: 'B dish' }));
  });

  it('owners can create and edit menu content; prices are validated in the database', async () => {
    expect((await save(a, ra, base(catA, { id: itemPub, name: 'Juice v2', price_amount: 13000 }))).error).toBeNull();
    expect((await admin.from('menu_items').select('name,price_amount').eq('id', itemPub).single()).data).toMatchObject({ name: 'Juice v2', price_amount: 13000 });
    expect((await save(a, ra, base(catA, { price_amount: -1 }))).error?.code).toBe('22023');
    expect((await save(a, ra, base(catA, { price_amount: 12.5 }))).error).not.toBeNull(); // not an integer
    expect((await save(a, ra, base(catA, { price_amount: 2_000_000_000 }))).error).not.toBeNull();
    expect((await save(a, ra, base(catA, { currency_code: 'ugx1' }))).error?.code).toBe('22023');
    expect((await save(a, ra, base(catA, { variants: [{ name: 'x', price_amount: -5 }] }))).error).not.toBeNull();
  });

  it('variants and add-ons sync atomically (removed ones are soft-deleted)', async () => {
    const before = (await admin.from('menu_item_variants').select('id').eq('item_id', itemPub).is('deleted_at', null)).data!;
    expect(before).toHaveLength(1);
    expect((await save(a, ra, base(catA, { id: itemPub, variants: [], addons: [] }))).error).toBeNull();
    expect((await admin.from('menu_item_variants').select('id').eq('item_id', itemPub).is('deleted_at', null)).data).toHaveLength(0);
    expect((await save(a, ra, base(catA, { id: itemPub, variants: [{ name: 'Large', price_amount: 15000 }], addons: [{ name: 'Ice', price_amount: 500 }] }))).error).toBeNull();
  });

  it('restaurant B cannot read, write or reference restaurant A menu data', async () => {
    for (const t of ['menu_categories', 'menu_items', 'menu_item_variants', 'menu_item_addons'] as const) {
      expect((await b.from(t).select('id').eq('restaurant_id', ra)).data ?? [], t).toHaveLength(0);
    }
    expect((await save(b, ra, base(catA))).error?.code).toBe('42501'); // someone else's restaurant
    expect((await save(b, rb, base(catA))).error?.code).toBe('22023'); // someone else's category
    expect((await save(b, rb, base(catB, { id: itemPub }))).error?.code).toBe('22023'); // someone else's item id
    expect((await b.from('menu_items').update({ name: 'HACKED' }).eq('id', itemPub).select('id')).data ?? []).toHaveLength(0);
    expect((await b.from('menu_categories').update({ name: 'HACKED' }).eq('id', catA).select('id')).data ?? []).toHaveLength(0);
    expect((await b.from('menu_categories').insert({ restaurant_id: ra, name: 'x' })).error).not.toBeNull();
    expect((await admin.from('menu_items').select('name').eq('id', itemPub).single()).data?.name).toBe('Juice v2');
  });

  it('image paths must belong to the restaurant', async () => {
    expect((await save(a, ra, base(catA, { image_path: `${rb}/items/x.webp` }))).error?.code).toBe('22023');
    expect((await save(a, ra, base(catA, { id: itemPub, image_path: `${ra}/items/x.webp` }))).error).toBeNull();
  });

  it('staff without administrative rights can read the menu but not change it', async () => {
    expect((await waiter.from('menu_items').select('id').eq('restaurant_id', ra)).data!.length).toBeGreaterThan(0);
    for (const who of [waiter, scoped]) {
      expect((await save(who, ra, base(catA))).error?.code).toBe('42501');
      expect((await who.from('menu_categories').insert({ restaurant_id: ra, name: 'Nope' })).error).not.toBeNull();
      expect((await who.from('menu_items').update({ is_available: false }).eq('id', itemPub).select('id')).data ?? []).toHaveLength(0);
      expect((await who.rpc('rotate_branch_qr', { p_branch: branchA })).error?.code).toBe('42501');
    }
  });

  it('anonymous visitors see nothing while the storefront is unpublished', async () => {
    expect((await anon.from('restaurants').select('id').eq('id', ra)).data ?? []).toHaveLength(0);
    for (const t of ['branches', 'menu_categories', 'menu_items', 'menu_item_variants', 'menu_item_addons', 'content_translations'] as const) {
      expect((await anon.from(t).select('restaurant_id').eq('restaurant_id', ra)).data ?? [], t).toHaveLength(0);
    }
  });

  it('once published, anonymous visitors see only published, visible, non-archived data', async () => {
    expect((await a.from('restaurants').update({ is_published: true }).eq('id', ra).select('id')).data).toHaveLength(1);
    const r = await anon.from('restaurants').select('id,name,slug,whatsapp_number').eq('id', ra);
    expect(r.data).toHaveLength(1);
    const cats = (await anon.from('menu_categories').select('id').eq('restaurant_id', ra)).data!.map((x) => x.id);
    expect(cats).toEqual([catA]); // hidden category not exposed
    const items = (await anon.from('menu_items').select('id').eq('restaurant_id', ra)).data!.map((x) => x.id);
    expect(items).toEqual([itemPub]); // draft + item in hidden category not exposed
    expect((await anon.from('menu_item_variants').select('id').eq('item_id', itemPub)).data).toHaveLength(1);
    expect((await anon.from('menu_item_addons').select('id').eq('item_id', itemPub)).data).toHaveLength(1);
    expect((await anon.from('branches').select('id').eq('restaurant_id', ra)).data!.length).toBeGreaterThan(0);
  });

  it('anonymous visitors cannot read private columns or other restaurants', async () => {
    expect((await anon.from('restaurants').select('*').eq('id', ra)).error).not.toBeNull();
    expect((await anon.from('restaurants').select('created_by').eq('id', ra)).error).not.toBeNull();
    expect((await anon.from('menu_items').select('*').eq('restaurant_id', ra)).error).not.toBeNull();
    expect((await anon.from('restaurants').select('id').eq('id', rb)).data ?? []).toHaveLength(0);
    expect((await anon.from('menu_items').update({ name: 'x' }).eq('id', itemPub)).error).not.toBeNull();
    expect((await anon.rpc('save_menu_item', { p_restaurant: ra, p_item: base(catA) })).error).not.toBeNull();
  });

  it('unavailable items stay visible (flagged); archived items disappear', async () => {
    expect((await a.from('menu_items').update({ is_available: false }).eq('id', itemPub).select('id')).data).toHaveLength(1);
    const row = (await anon.from('menu_items').select('id,is_available').eq('id', itemPub).single()).data;
    expect(row?.is_available).toBe(false);
    await a.from('menu_items').update({ is_available: true, archived_at: new Date().toISOString() }).eq('id', itemPub);
    expect((await anon.from('menu_items').select('id').eq('id', itemPub)).data ?? []).toHaveLength(0);
    await admin.from('menu_items').update({ archived_at: null }).eq('id', itemPub);
  });

  it('suspended restaurants disappear from the public site', async () => {
    await admin.from('restaurants').update({ status: 'suspended' }).eq('id', ra);
    expect((await anon.from('restaurants').select('id').eq('id', ra)).data ?? []).toHaveLength(0);
    expect((await anon.from('menu_items').select('id').eq('restaurant_id', ra)).data ?? []).toHaveLength(0);
    await admin.from('restaurants').update({ status: 'active' }).eq('id', ra);
  });

  it('translations: stored per entity, public only for public entities, never cross-tenant', async () => {
    const tr = (restaurant: string, type: string, id: string, value: string) => ({ restaurant_id: restaurant, entity_type: type, entity_id: id, field: 'name', locale: 'sw', value });
    expect((await a.from('content_translations').insert(tr(ra, 'menu_item', itemPub, 'Juisi'))).error).toBeNull();
    expect((await a.from('content_translations').insert(tr(ra, 'menu_category', catA, 'Vinywaji'))).error).toBeNull();
    expect((await a.from('content_translations').insert(tr(ra, 'menu_item', itemDraft, 'Rasimu'))).error).toBeNull();
    // entity from another restaurant is refused by the integrity trigger
    expect((await a.from('content_translations').insert(tr(ra, 'menu_item', itemB, 'Leak'))).error?.code).toBe('23514');
    expect((await a.from('content_translations').insert(tr(ra, 'menu_category', catB, 'Leak'))).error?.code).toBe('23514');
    // public sees translations of public entities only
    const pub = (await anon.from('content_translations').select('entity_id,value').eq('restaurant_id', ra)).data!;
    expect(pub.map((x) => x.entity_id).sort()).toEqual([catA, itemPub].sort());
    // other tenant sees none; staff cannot write
    expect((await b.from('content_translations').select('id').eq('restaurant_id', ra).eq('entity_type', 'menu_item')).data!.map((x) => x.id).length).toBe(pub.filter((x) => x.entity_id === itemPub).length); // only the public one via public policy
    expect((await waiter.from('content_translations').insert(tr(ra, 'menu_item', itemPub, 'x'))).error).not.toBeNull();
  });

  it('QR: branch tokens are visible publicly, rotate only for owners/managers, and never touch the restaurant URL', async () => {
    const before = (await admin.from('branches').select('qr_token').eq('id', branchA).single()).data!.qr_token as string;
    expect((await anon.from('branches').select('qr_token').eq('id', branchA).single()).data?.qr_token).toBe(before);
    expect((await b.rpc('rotate_branch_qr', { p_branch: branchA })).error?.code).toBe('42501');
    expect((await anon.rpc('rotate_branch_qr', { p_branch: branchA })).error).not.toBeNull();
    const rotated = await a.rpc('rotate_branch_qr', { p_branch: branchA });
    expect(rotated.error).toBeNull();
    expect(rotated.data).not.toBe(before);
    expect((await admin.from('restaurants').select('slug').eq('id', ra).single()).data?.slug).toBe(`menu-a-${run}`);
    expect((await a.rpc('rotate_branch_qr', { p_branch: branchB })).error?.code).toBe('42501'); // another tenant's branch
    expect((await a.from('branches').update({ qr_token: 'forged' }).eq('id', branchA)).error).not.toBeNull(); // no direct column grant
  });
});
