import type { Locale } from './config';

export interface ContentTranslation {
  entity_type: string;
  entity_id: string;
  field: string;
  locale: string;
  value: string;
}

/**
 * Owner-entered content (restaurant, menu item, category...) in the viewer's language.
 * Order: exact locale -> fallback (the entity's own default-language column). Never machine-translates.
 */
export function pickTranslation(
  rows: readonly ContentTranslation[],
  entityType: string,
  entityId: string,
  field: 'name' | 'description',
  locale: Locale,
  fallback: string,
): string {
  const hit = rows.find(
    (r) => r.entity_type === entityType && r.entity_id === entityId && r.field === field && r.locale === locale && r.value.trim() !== '',
  );
  return hit ? hit.value : fallback;
}
