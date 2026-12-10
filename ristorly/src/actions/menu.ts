'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getTenant, type Tenant } from '@/lib/auth/context';
import { can } from '@/lib/permissions';
import { nextLocalMidnight } from '@/lib/availability';
import { parseMoneyInput } from '@/lib/money';
import { availabilityModes, categorySchema, flagSchema, itemSchema, type CategoryInput, type ItemInput } from '@/lib/menu-validation';
import type { ActionResult } from '@/lib/validation';

const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'v.invalid';
const blank = (v: string | undefined | null) => (v && v.trim() !== '' ? v.trim() : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Restaurant id ALWAYS comes from the signed-in member's tenant, never from the client. */
async function manager(): Promise<Tenant | null> {
  const tenant = await getTenant();
  if (!tenant) redirect('/login');
  return can(tenant.role, 'menu.manage') ? tenant : null;
}
const DENIED: ActionResult = { ok: false, error: 'err.notAllowed' };
const refresh = () => { revalidatePath('/dashboard/menu', 'layout'); };

// ───────── Categories ─────────
export async function createCategoryAction(input: CategoryInput): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const tenant = await manager();
  if (!tenant) return DENIED;
  const db = createClient();
  const last = await db.from('menu_categories').select('sort_order').eq('restaurant_id', tenant.restaurant.id).is('deleted_at', null).order('sort_order', { ascending: false }).limit(1);
  const next = ((last.data?.[0] as { sort_order: number } | undefined)?.sort_order ?? -1) + 1;
  const { error } = await db.from('menu_categories').insert({
    restaurant_id: tenant.restaurant.id, name: parsed.data.name, description: blank(parsed.data.description),
    is_visible: parsed.data.isVisible, sort_order: next,
  });
  if (error) return { ok: false, error: 'err.saveFailed' };
  refresh();
  return { ok: true, message: 'msg.categoryAdded' };
}

export async function updateCategoryAction(id: string, input: CategoryInput): Promise<ActionResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success || !UUID.test(id)) return { ok: false, error: parsed.success ? 'v.invalid' : firstIssue(parsed.error) };
  const tenant = await manager();
  if (!tenant) return DENIED;
  const { data, error } = await createClient().from('menu_categories')
    .update({ name: parsed.data.name, description: blank(parsed.data.description), is_visible: parsed.data.isVisible })
    .eq('id', id).eq('restaurant_id', tenant.restaurant.id).is('deleted_at', null).select('id');
  if (error || !data?.length) return { ok: false, error: 'err.saveFailed' };
  refresh();
  return { ok: true, message: 'msg.categorySaved' };
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: 'v.invalid' };
  const tenant = await manager();
  if (!tenant) return DENIED;
  const db = createClient();
  const items = await db.from('menu_items').select('id', { count: 'exact', head: true })
    .eq('restaurant_id', tenant.restaurant.id).eq('category_id', id).is('archived_at', null);
  if (items.error) return { ok: false, error: 'err.saveFailed' };
  if ((items.count ?? 0) > 0) return { ok: false, error: 'err.categoryNotEmpty' };
  const { data, error } = await db.from('menu_categories').update({ deleted_at: new Date().toISOString() })
    .eq('id', id).eq('restaurant_id', tenant.restaurant.id).is('deleted_at', null).select('id');
  if (error || !data?.length) return { ok: false, error: 'err.saveFailed' };
  refresh();
  return { ok: true, message: 'msg.categoryDeleted' };
}

async function reorder(table: 'menu_categories' | 'menu_items', scope: Record<string, string>, id: string, dir: 'up' | 'down', activeColumn: 'deleted_at' | 'archived_at') {
  const tenant = await manager();
  if (!tenant) return DENIED;
  const db = createClient();
  let q = db.from(table).select('id').eq('restaurant_id', tenant.restaurant.id).is(activeColumn, null).order('sort_order').order('created_at');
  for (const [k, v] of Object.entries(scope)) q = q.eq(k, v);
  const { data, error } = await q;
  if (error || !data) return { ok: false, error: 'err.saveFailed' } as ActionResult;
  const ids = (data as { id: string }[]).map((r) => r.id);
  const i = ids.indexOf(id);
  const j = dir === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return { ok: true } as ActionResult;
  [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  for (let pos = 0; pos < ids.length; pos++) {
    const { error: e } = await db.from(table).update({ sort_order: pos }).eq('id', ids[pos]!).eq('restaurant_id', tenant.restaurant.id);
    if (e) return { ok: false, error: 'err.saveFailed' } as ActionResult;
  }
  refresh();
  return { ok: true } as ActionResult;
}
export async function moveCategoryAction(id: string, dir: 'up' | 'down'): Promise<ActionResult> {
  if (!UUID.test(id) || (dir !== 'up' && dir !== 'down')) return { ok: false, error: 'v.invalid' };
  return reorder('menu_categories', {}, id, dir, 'deleted_at');
}
export async function moveItemAction(id: string, categoryId: string, dir: 'up' | 'down'): Promise<ActionResult> {
  if (!UUID.test(id) || !UUID.test(categoryId) || (dir !== 'up' && dir !== 'down')) return { ok: false, error: 'v.invalid' };
  return reorder('menu_items', { category_id: categoryId }, id, dir, 'archived_at');
}

// ───────── Items ─────────
export async function saveItemAction(input: ItemInput): Promise<ActionResult & { id?: string }> {
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const tenant = await manager();
  if (!tenant) return DENIED;
  const v = parsed.data;
  // Prices are re-parsed on the server with integer-only maths (schema already guaranteed they parse).
  const price = parseMoneyInput(v.price, v.currency);
  if (price === null) return { ok: false, error: 'v.price' };
  const opt = (o: { id?: string; name: string; price: string; isAvailable: boolean }) => ({
    id: o.id || null, name: o.name, price_amount: parseMoneyInput(o.price, v.currency), is_available: o.isAvailable,
  });
  const imagePath = v.imagePath && v.imagePath.startsWith(`${tenant.restaurant.id}/`) ? v.imagePath : null;
  const db = createClient();

  let previousImage: string | null = null;
  if (v.id) {
    const prev = await db.from('menu_items').select('image_path').eq('id', v.id).eq('restaurant_id', tenant.restaurant.id).maybeSingle();
    previousImage = (prev.data as { image_path: string | null } | null)?.image_path ?? null;
  }
  const { data, error } = await db.rpc('save_menu_item', {
    p_restaurant: tenant.restaurant.id,
    p_item: {
      id: v.id || null, category_id: v.categoryId, name: v.name, description: blank(v.description),
      price_amount: price, currency_code: v.currency, image_path: imagePath,
      is_published: v.isPublished, is_featured: v.isFeatured, is_popular: v.isPopular,
      variants: v.variants.map(opt), addons: v.addons.map(opt),
    },
  });
  if (error) return { ok: false, error: error.code === '42501' ? 'err.notAllowed' : 'err.saveFailed' };
  if (previousImage && previousImage !== imagePath) await db.storage.from('menu-images').remove([previousImage]); // best effort
  refresh();
  return { ok: true, message: 'msg.itemSaved', id: data as string };
}

export async function setItemAvailabilityAction(id: string, mode: (typeof availabilityModes)[number]): Promise<ActionResult> {
  if (!UUID.test(id) || !availabilityModes.includes(mode)) return { ok: false, error: 'v.invalid' };
  const tenant = await manager();
  if (!tenant) return DENIED;
  const patch =
    mode === 'available' ? { is_available: true, unavailable_until: null }
    : mode === 'today' ? { is_available: true, unavailable_until: nextLocalMidnight(new Date(), tenant.restaurant.timezone).toISOString() }
    : { is_available: false, unavailable_until: null };
  const { data, error } = await createClient().from('menu_items').update(patch).eq('id', id).eq('restaurant_id', tenant.restaurant.id).select('id');
  if (error || !data?.length) return { ok: false, error: 'err.saveFailed' };
  refresh();
  return { ok: true };
}

export async function toggleItemFlagAction(id: string, flag: string, value: boolean): Promise<ActionResult> {
  const f = flagSchema.safeParse(flag);
  if (!UUID.test(id) || !f.success || typeof value !== 'boolean') return { ok: false, error: 'v.invalid' };
  const tenant = await manager();
  if (!tenant) return DENIED;
  const { data, error } = await createClient().from('menu_items').update({ [f.data]: value }).eq('id', id).eq('restaurant_id', tenant.restaurant.id).select('id');
  if (error || !data?.length) return { ok: false, error: 'err.saveFailed' };
  refresh();
  return { ok: true };
}

export async function archiveItemAction(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: 'v.invalid' };
  const tenant = await manager();
  if (!tenant) return DENIED;
  const { data, error } = await createClient().from('menu_items').update({ archived_at: new Date().toISOString() })
    .eq('id', id).eq('restaurant_id', tenant.restaurant.id).is('archived_at', null).select('id');
  if (error || !data?.length) return { ok: false, error: 'err.saveFailed' };
  refresh();
  return { ok: true, message: 'msg.itemArchived' };
}
