import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { ContentTranslation } from '@/i18n/content';
import type { Branch, MenuCategory, MenuItem, MenuOption, Restaurant } from '@/types/db';

// Explicit public columns only (anonymous visitors have column-level grants; select('*') would be refused).
const R = 'id,name,slug,description,phone,email,whatsapp_number,opening_hours,logo_path,cover_path,timezone,currency_code,default_locale,is_published';
const B = 'id,restaurant_id,name,address_line,city,latitude,longitude,phone,is_primary,qr_token,deleted_at';
const C = 'id,restaurant_id,name,description,sort_order,is_visible,deleted_at';
const I = 'id,restaurant_id,category_id,name,description,price_amount,currency_code,image_path,is_available,unavailable_until,is_published,is_featured,is_popular,sort_order,archived_at';
const O = 'id,item_id,name,price_amount,is_available,sort_order';

export type PublicRestaurant = Pick<Restaurant, 'id' | 'name' | 'slug' | 'description' | 'phone' | 'email' | 'whatsapp_number' | 'opening_hours' | 'logo_path' | 'cover_path' | 'timezone' | 'currency_code' | 'default_locale' | 'is_published'>;

export interface Storefront {
  restaurant: PublicRestaurant;
  branches: Branch[];
  categories: MenuCategory[];
  items: MenuItem[];
  variants: MenuOption[];
  addons: MenuOption[];
  translations: ContentTranslation[];
}

/**
 * Loads a restaurant's public page through the caller's (usually anonymous) session, so Postgres RLS decides
 * what is visible. Signed-in members of the restaurant can preview it before publishing.
 */
export const loadStorefront = cache(async (slug: string): Promise<Storefront | null> => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 60) return null;
  const db = createClient();
  const { data: r } = await db.from('restaurants').select(R).eq('slug', slug).maybeSingle();
  const restaurant = r as PublicRestaurant | null;
  if (!restaurant) return null;
  const rid = restaurant.id;

  const [b, c, i, v, a, t] = await Promise.all([
    db.from('branches').select(B).eq('restaurant_id', rid).is('deleted_at', null).order('is_primary', { ascending: false }).order('name'),
    db.from('menu_categories').select(C).eq('restaurant_id', rid).eq('is_visible', true).is('deleted_at', null).order('sort_order').order('created_at'),
    db.from('menu_items').select(I).eq('restaurant_id', rid).eq('is_published', true).is('archived_at', null).order('sort_order').order('created_at'),
    db.from('menu_item_variants').select(O).eq('restaurant_id', rid).is('deleted_at', null).order('sort_order'),
    db.from('menu_item_addons').select(O).eq('restaurant_id', rid).is('deleted_at', null).order('sort_order'),
    db.from('content_translations').select('entity_type,entity_id,field,locale,value').eq('restaurant_id', rid),
  ]);
  const categories = (c.data ?? []) as MenuCategory[];
  const visible = new Set(categories.map((x) => x.id));
  const items = ((i.data ?? []) as MenuItem[]).filter((x) => visible.has(x.category_id));
  const itemIds = new Set(items.map((x) => x.id));
  return {
    restaurant,
    branches: (b.data ?? []) as Branch[],
    categories,
    items,
    variants: ((v.data ?? []) as MenuOption[]).filter((x) => itemIds.has(x.item_id)),
    addons: ((a.data ?? []) as MenuOption[]).filter((x) => itemIds.has(x.item_id)),
    translations: (t.data ?? []) as ContentTranslation[],
  };
});
