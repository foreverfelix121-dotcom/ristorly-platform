'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getTenant, getUser } from '@/lib/auth/context';
import { can } from '@/lib/permissions';
import {
  branchSchema,
  onboardingSchema,
  restaurantSettingsSchema,
  type ActionResult,
  type BranchInput,
  type OnboardingInput,
  type RestaurantSettingsInput,
} from '@/lib/validation';

const firstIssue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? 'v.invalid';
const blank = (v: string | undefined | null) => (v && v.trim() !== '' ? v.trim() : null);
const NOT_ALLOWED: ActionResult = { ok: false, error: 'err.notAllowed' };

export async function createRestaurantAction(input: OnboardingInput): Promise<ActionResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  if (!(await getUser())) redirect('/login');

  const v = parsed.data;
  const { error } = await createClient().rpc('create_restaurant', {
    p_name: v.name,
    p_slug: v.slug,
    p_phone: blank(v.phone),
    p_city: blank(v.city),
    p_address: blank(v.address),
    p_branch_name: blank(v.branchName),
  });

  if (error) {
    if (error.code === '23505') return { ok: false, error: 'err.slugTaken' };
    if (error.code === '22023') return { ok: false, error: 'err.slugReserved' };
    if (error.code === '54000') return { ok: false, error: 'err.restaurantLimit' };
    return { ok: false, error: 'err.createRestaurant' };
  }
  redirect('/dashboard');
}

export async function updateRestaurantAction(input: RestaurantSettingsInput): Promise<ActionResult> {
  const parsed = restaurantSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const tenant = await getTenant();
  if (!tenant) redirect('/login');
  if (!can(tenant.role, 'restaurant.update')) return NOT_ALLOWED;

  const v = parsed.data;
  // RLS is the real gate; .select() lets us detect a silently filtered (0-row) update.
  const { data, error } = await createClient()
    .from('restaurants')
    .update({ name: v.name, phone: blank(v.phone), email: blank(v.email), description: blank(v.description) })
    .eq('id', tenant.restaurant.id)
    .select('id');
  if (error || !data?.length) return { ok: false, error: 'err.saveFailed' };

  revalidatePath('/dashboard', 'layout');
  return { ok: true, message: 'msg.settingsSaved' };
}

export async function createBranchAction(input: BranchInput): Promise<ActionResult> {
  const parsed = branchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const tenant = await getTenant();
  if (!tenant) redirect('/login');
  if (!can(tenant.role, 'branch.manage')) return NOT_ALLOWED;

  const v = parsed.data;
  const num = (x: number | '' | undefined) => (x === '' || x === undefined ? null : x);
  const { error } = await createClient().from('branches').insert({
    restaurant_id: tenant.restaurant.id,
    name: v.name,
    address_line: blank(v.addressLine),
    city: blank(v.city),
    phone: blank(v.phone),
    latitude: num(v.latitude),
    longitude: num(v.longitude),
  });
  if (error) return { ok: false, error: 'err.branchFailed' };

  revalidatePath('/dashboard/branches');
  return { ok: true, message: 'msg.branchAdded' };
}
