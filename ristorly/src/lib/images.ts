import { getPublicEnv } from '@/lib/env';

export const IMAGE_BUCKET = 'menu-images';

/** Public URL for a stored image path ("<restaurantId>/..."). Returns null for empty paths. */
export function publicImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = getPublicEnv().NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, '');
  return `${base}/storage/v1/object/public/${IMAGE_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;
}
