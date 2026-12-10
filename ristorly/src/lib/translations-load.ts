import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { LOCALES, isLocale, type Locale } from '@/i18n/config';

export type TranslationValues = Record<string, { name: string; description: string }>;

/** Existing owner translations of one entity, shaped for TranslationsForm. */
export async function loadEntityTranslations(restaurantId: string, entityType: string, entityId: string, defaultLocale: string) {
  const locales: Locale[] = LOCALES.filter((l) => l !== defaultLocale);
  const initial: TranslationValues = {};
  for (const l of locales) initial[l] = { name: '', description: '' };
  const { data } = await createClient().from('content_translations').select('field,locale,value')
    .eq('restaurant_id', restaurantId).eq('entity_type', entityType).eq('entity_id', entityId);
  for (const r of (data ?? []) as { field: string; locale: string; value: string }[]) {
    if (isLocale(r.locale) && initial[r.locale] && (r.field === 'name' || r.field === 'description')) initial[r.locale]![r.field] = r.value;
  }
  return { locales, initial };
}
