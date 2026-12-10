import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { storefrontUrl } from '@/lib/qr-url';
import type { Tenant } from '@/lib/auth/context';

export interface QrTarget { key: string; label: string | null; url: string; branchId: string | null }

/** Every URL is built server-side from the caller's own restaurant and branches; the client never supplies a URL. */
export async function loadQrTargets(tenant: Tenant): Promise<QrTarget[]> {
  const site = getPublicEnv().NEXT_PUBLIC_SITE_URL;
  const { data } = await createClient().from('branches').select('id,name,qr_token,is_primary')
    .eq('restaurant_id', tenant.restaurant.id).is('deleted_at', null).order('is_primary', { ascending: false }).order('name');
  const branches = (data ?? []) as { id: string; name: string; qr_token: string }[];
  return [
    { key: 'restaurant', label: null, url: storefrontUrl(site, tenant.restaurant.slug), branchId: null },
    ...branches.map((b) => ({ key: b.id, label: b.name, url: storefrontUrl(site, tenant.restaurant.slug, b.qr_token), branchId: b.id })),
  ];
}
