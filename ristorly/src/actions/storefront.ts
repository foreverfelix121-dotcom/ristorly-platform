'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getTenant } from '@/lib/auth/context';
import { can } from '@/lib/permissions';
import { DAYS, type OpeningHours } from '@/lib/hours';
import { storefrontSchema, type StorefrontInput } from '@/lib/menu-validation';
import type { ActionResult } from '@/lib/validation';

export async function updateStorefrontAction(input: StorefrontInput): Promise<ActionResult> {
  const parsed = storefrontSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'v.invalid' };
  const tenant = await getTenant();
  if (!tenant) redirect('/login');
  if (!can(tenant.role, 'restaurant.update')) return { ok: false, error: 'err.notAllowed' };

  const v = parsed.data;
  const owned = (p: string | null | undefined) => (p && p.startsWith(`${tenant.restaurant.id}/`) ? p : null);
  const hours: OpeningHours = {};
  for (const d of DAYS) {
    const h = v.hours[d];
    if (h) hours[d] = h.closed ? [] : [{ open: h.open, close: h.close }];
  }
  const db = createClient();
  const { data, error } = await db.from('restaurants').update({
    is_published: v.isPublished,
    whatsapp_number: v.whatsapp ? v.whatsapp.replace(/[ -]/g, '') : null,
    opening_hours: hours,
    logo_path: owned(v.logoPath),
    cover_path: owned(v.coverPath),
  }).eq('id', tenant.restaurant.id).select('id');
  if (error || !data?.length) return { ok: false, error: 'err.saveFailed' };

  const stale = [tenant.restaurant.logo_path, tenant.restaurant.cover_path].filter(
    (p): p is string => !!p && p !== owned(v.logoPath) && p !== owned(v.coverPath),
  );
  if (stale.length) await db.storage.from('menu-images').remove(stale); // best effort

  revalidatePath('/dashboard', 'layout');
  revalidatePath(`/r/${tenant.restaurant.slug}`);
  return { ok: true, message: 'msg.storefrontSaved' };
}

export async function rotateBranchQrAction(branchId: string): Promise<ActionResult> {
  const tenant = await getTenant();
  if (!tenant) redirect('/login');
  if (!can(tenant.role, 'qr.manage')) return { ok: false, error: 'err.notAllowed' };
  if (!/^[0-9a-f-]{36}$/i.test(branchId)) return { ok: false, error: 'v.invalid' };
  // Defence in depth: the branch must belong to the caller's restaurant (the RPC re-checks role and ownership).
  const own = await createClient().from('branches').select('id').eq('id', branchId).eq('restaurant_id', tenant.restaurant.id).maybeSingle();
  if (!own.data) return { ok: false, error: 'err.notAllowed' };
  const { error } = await createClient().rpc('rotate_branch_qr', { p_branch: branchId });
  if (error) return { ok: false, error: 'err.saveFailed' };
  revalidatePath('/dashboard/qr');
  return { ok: true, message: 'msg.qrRotated' };
}
