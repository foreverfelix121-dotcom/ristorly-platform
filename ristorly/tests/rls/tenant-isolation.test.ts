/**
 * Cross-restaurant access tests against a REAL Postgres with the migrations applied.
 * Run only against a LOCAL Supabase (`supabase start`): it creates users and data.
 * Skipped automatically unless RLS_* env vars are set.
 */
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';

const url = process.env.RLS_SUPABASE_URL;
const anonKey = process.env.RLS_SUPABASE_ANON_KEY;
const serviceKey = process.env.RLS_SUPABASE_SERVICE_ROLE_KEY;
const enabled = Boolean(url && anonKey && serviceKey);
const suite = enabled ? describe : describe.skip;

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const PASSWORD = 'Test-password-12345';
const run = randomUUID().slice(0, 8);

suite('multi-tenant isolation (RLS)', () => {
  const admin = createClient(url!, serviceKey!, opts);
  let owner: Record<'a' | 'b', SupabaseClient>;
  let rid: Record<'a' | 'b', string>;
  let waiter: SupabaseClient;
  let scopedManager: SupabaseClient;
  let secondBranchA: string;
  let anon: SupabaseClient;

  async function makeUser(tag: string) {
    const email = `${tag}-${run}@test.ristorly.local`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: tag } });
    if (error || !data.user) throw error ?? new Error('user not created');
    const client = createClient(url!, anonKey!, opts);
    const signIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
    if (signIn.error) throw signIn.error;
    return { id: data.user.id, client };
  }

  beforeAll(async () => {
    anon = createClient(url!, anonKey!, opts);
    const a = await makeUser('owner-a');
    const b = await makeUser('owner-b');
    owner = { a: a.client, b: b.client };

    const ra = await a.client.rpc('create_restaurant', { p_name: 'Restaurant A', p_slug: `rest-a-${run}` });
    const rb = await b.client.rpc('create_restaurant', { p_name: 'Restaurant B', p_slug: `rest-b-${run}` });
    expect(ra.error).toBeNull();
    expect(rb.error).toBeNull();
    rid = { a: ra.data as string, b: rb.data as string };

    const w = await makeUser('waiter-a');
    waiter = w.client;
    await admin.from('restaurant_members').insert({ restaurant_id: rid.a, user_id: w.id, role: 'waiter' });

    const branch = await admin.from('branches').insert({ restaurant_id: rid.a, name: 'Second branch A' }).select('id').single();
    secondBranchA = branch.data!.id;
    const m = await makeUser('scoped-manager-a');
    scopedManager = m.client;
    await admin.from('restaurant_members').insert({ restaurant_id: rid.a, user_id: m.id, role: 'manager', branch_id: secondBranchA });
  });

  const tables = ['restaurants', 'branches', 'restaurant_members', 'subscriptions', 'audit_logs'] as const;
  const scopeCol = (t: string) => (t === 'restaurants' ? 'id' : 'restaurant_id');

  it('owners can read their own restaurant data', async () => {
    for (const t of tables) {
      const { data, error } = await owner.a.from(t).select('*').eq(scopeCol(t), rid.a);
      expect(error).toBeNull();
      expect(data?.length, t).toBeGreaterThan(0);
    }
  });

  it("restaurant B cannot read restaurant A's rows in any tenant table", async () => {
    for (const t of tables) {
      const { data } = await owner.b.from(t).select('*').eq(scopeCol(t), rid.a);
      expect(data ?? [], t).toHaveLength(0);
    }
  });

  it('an unfiltered query returns only the caller’s own tenant', async () => {
    const { data } = await owner.b.from('branches').select('restaurant_id');
    expect(new Set((data ?? []).map((r) => r.restaurant_id))).toEqual(new Set([rid.b]));
  });

  it("restaurant B cannot update A's restaurant", async () => {
    const { data } = await owner.b.from('restaurants').update({ name: 'HACKED' }).eq('id', rid.a).select('id');
    expect(data ?? []).toHaveLength(0);
    const check = await admin.from('restaurants').select('name').eq('id', rid.a).single();
    expect(check.data?.name).toBe('Restaurant A');
  });

  it("restaurant B cannot insert branches or members into A", async () => {
    const branch = await owner.b.from('branches').insert({ restaurant_id: rid.a, name: 'Injected' });
    expect(branch.error).not.toBeNull();
    const me = (await owner.b.auth.getUser()).data.user!.id;
    const member = await owner.b.from('restaurant_members').insert({ restaurant_id: rid.a, user_id: me, role: 'owner' });
    expect(member.error).not.toBeNull();
  });

  it("restaurant B cannot promote itself or change A's members", async () => {
    const { data } = await owner.b.from('restaurant_members').update({ role: 'manager' }).eq('restaurant_id', rid.a).select('id');
    expect(data ?? []).toHaveLength(0);
  });

  it('clients cannot change protected columns or write audit logs / subscriptions', async () => {
    expect((await owner.a.from('restaurants').update({ status: 'suspended' }).eq('id', rid.a)).error).not.toBeNull();
    expect((await owner.a.from('audit_logs').insert({ restaurant_id: rid.a, action: 'forged' })).error).not.toBeNull();
    expect((await owner.a.from('subscriptions').update({ status: 'active' }).eq('restaurant_id', rid.a)).error).not.toBeNull();
    expect((await owner.a.from('restaurants').insert({ name: 'Direct', slug: `direct-${run}` })).error).not.toBeNull();
  });

  it('anonymous visitors read nothing', async () => {
    for (const t of [...tables, 'profiles', 'plans'] as const) {
      const { data, error } = await anon.from(t).select('*').limit(5);
      expect(error !== null || (data ?? []).length === 0, t).toBe(true);
    }
    expect((await anon.rpc('create_restaurant', { p_name: 'Anon Co', p_slug: `anon-${run}` })).error).not.toBeNull();
  });

  it('waiters see the restaurant but not billing, audit logs, roster or admin writes', async () => {
    expect((await waiter.from('restaurants').select('id').eq('id', rid.a)).data).toHaveLength(1);
    expect((await waiter.from('subscriptions').select('id').eq('restaurant_id', rid.a)).data ?? []).toHaveLength(0);
    expect((await waiter.from('audit_logs').select('id').eq('restaurant_id', rid.a)).data ?? []).toHaveLength(0);
    const roster = await waiter.from('restaurant_members').select('id').eq('restaurant_id', rid.a);
    expect(roster.data).toHaveLength(1); // only their own membership
    expect((await waiter.from('restaurants').update({ name: 'x' }).eq('id', rid.a).select('id')).data ?? []).toHaveLength(0);
    expect((await waiter.from('branches').insert({ restaurant_id: rid.a, name: 'Nope' })).error).not.toBeNull();
  });

  it('branch-scoped managers see only their branch and cannot administer the restaurant', async () => {
    const { data } = await scopedManager.from('branches').select('id').eq('restaurant_id', rid.a);
    expect((data ?? []).map((r) => r.id)).toEqual([secondBranchA]);
    expect((await scopedManager.from('branches').insert({ restaurant_id: rid.a, name: 'Nope' })).error).not.toBeNull();
    expect((await scopedManager.from('restaurants').update({ name: 'x' }).eq('id', rid.a).select('id')).data ?? []).toHaveLength(0);
  });

  it('a restaurant always keeps one active owner', async () => {
    const me = (await owner.a.auth.getUser()).data.user!.id;
    const { error } = await owner.a.from('restaurant_members').update({ role: 'manager' }).eq('restaurant_id', rid.a).eq('user_id', me);
    expect(error).not.toBeNull();
  });

  it('create_restaurant rejects duplicate and reserved slugs', async () => {
    const dup = await owner.b.rpc('create_restaurant', { p_name: 'Dup', p_slug: `rest-a-${run}` });
    expect(dup.error?.code).toBe('23505');
    const reserved = await owner.b.rpc('create_restaurant', { p_name: 'Admin', p_slug: 'admin' });
    expect(reserved.error?.code).toBe('22023');
  });

  it('teammates can see each other’s profiles; strangers cannot', async () => {
    const aUser = (await owner.a.auth.getUser()).data.user!.id;
    expect((await owner.b.from('profiles').select('id').eq('id', aUser)).data ?? []).toHaveLength(0);
    expect((await waiter.from('profiles').select('id').eq('id', aUser)).data).toHaveLength(1);
  });
  it('content translations: owners write their own, nobody crosses tenants, staff cannot write', async () => {
    const row = (restaurant: string, value: string) => ({
      restaurant_id: restaurant, entity_type: 'restaurant', entity_id: restaurant, field: 'name', locale: 'sw', value,
    });
    expect((await owner.a.from('content_translations').insert(row(rid.a, 'Mgahawa A'))).error).toBeNull();
    // other tenant cannot read or write it
    expect((await owner.b.from('content_translations').select('id').eq('restaurant_id', rid.a)).data ?? []).toHaveLength(0);
    expect((await owner.b.from('content_translations').insert(row(rid.a, 'x'))).error).not.toBeNull();
    expect((await owner.b.from('content_translations').update({ value: 'HACKED' }).eq('restaurant_id', rid.a).select('id')).data ?? []).toHaveLength(0);
    expect((await owner.b.from('content_translations').delete().eq('restaurant_id', rid.a).select('id')).data ?? []).toHaveLength(0);
    // waiter can read but not write
    expect((await waiter.from('content_translations').select('id').eq('restaurant_id', rid.a)).data).toHaveLength(1);
    expect((await waiter.from('content_translations').insert({ ...row(rid.a, 'y'), field: 'description' })).error).not.toBeNull();
    // restaurant-entity rows must point at their own restaurant; unknown languages are rejected
    expect((await owner.a.from('content_translations').insert({ ...row(rid.a, 'z'), entity_id: rid.b, field: 'description' })).error).not.toBeNull();
    expect((await owner.a.from('content_translations').insert({ ...row(rid.a, 'z'), locale: 'xx', field: 'description' })).error).not.toBeNull();
    // original is untouched
    const check = await admin.from('content_translations').select('value').eq('restaurant_id', rid.a);
    expect(check.data?.map((r) => r.value)).toEqual(['Mgahawa A']);
  });

  it('users can save their own language but not someone else’s, and unknown languages are rejected', async () => {
    const me = (await owner.a.auth.getUser()).data.user!.id;
    expect((await owner.a.from('profiles').update({ locale: 'sw' }).eq('id', me)).error).toBeNull();
    expect((await owner.a.from('profiles').update({ locale: 'xx' }).eq('id', me)).error).not.toBeNull();
    const other = (await owner.b.auth.getUser()).data.user!.id;
    expect((await owner.a.from('profiles').update({ locale: 'lg' }).eq('id', other).select('id')).data ?? []).toHaveLength(0);
    expect((await anon.from('languages').select('code')).data?.length).toBeGreaterThanOrEqual(3);
  });
});
