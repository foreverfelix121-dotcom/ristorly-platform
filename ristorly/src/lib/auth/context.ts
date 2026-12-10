import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { can, isRole, type Permission, type Role } from '@/lib/permissions';
import type { Restaurant } from '@/types/db';

export interface Tenant {
  userId: string;
  email: string | undefined;
  role: Role;
  branchId: string | null;
  restaurant: Restaurant;
}

export const getUser = cache(async () => {
  const { data } = await createClient().auth.getUser();
  return data.user;
});

const RESTAURANT_COLUMNS = 'id,name,slug,status,currency_code,country_code,timezone,phone,email,description,default_locale,is_published,whatsapp_number,opening_hours,logo_path,cover_path';

/** The caller's active restaurant (earliest membership). RLS guarantees only their own rows come back. */
export const getTenant = cache(async (): Promise<Tenant | null> => {
  const user = await getUser();
  if (!user) return null;
  const { data } = await createClient()
    .from('restaurant_members')
    .select(`role, branch_id, restaurant:restaurants(${RESTAURANT_COLUMNS})`)
    .eq('user_id', user.id)
    .eq('is_active', true)
    .order('created_at', { ascending: true })
    .limit(1);
  const row = data?.[0] as unknown as { role: string; branch_id: string | null; restaurant: Restaurant | null } | undefined;
  if (!row || !row.restaurant || !isRole(row.role)) return null;
  return { userId: user.id, email: user.email, role: row.role, branchId: row.branch_id, restaurant: row.restaurant };
});

export async function requireTenant(): Promise<Tenant> {
  const user = await getUser();
  if (!user) redirect('/login');
  const tenant = await getTenant();
  if (!tenant) redirect('/onboarding');
  return tenant;
}

export async function requirePermission(permission: Permission): Promise<Tenant> {
  const tenant = await requireTenant();
  if (!can(tenant.role, permission)) redirect('/dashboard?forbidden=1');
  return tenant;
}
