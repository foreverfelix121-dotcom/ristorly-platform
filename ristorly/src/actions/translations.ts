'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getTenant } from '@/lib/auth/context';
import { can } from '@/lib/permissions';
import { LOCALES, isLocale } from '@/i18n/config';
import type { ActionResult } from '@/lib/validation';

const entrySchema = z.object({
  name: z.string().trim().max(120, 'v.nameMax').optional(),
  description: z.string().trim().max(1000, 'v.descMax').optional(),
});
const inputSchema = z.object({
  entityType: z.enum(['restaurant', 'menu_category', 'menu_item']),
  entityId: z.string().uuid(),
  values: z.record(z.enum(LOCALES), entrySchema),
});
export type SaveTranslationsInput = z.input<typeof inputSchema>;

/**
 * Owner-written translations for the restaurant, a category or an item.
 * Blank value = remove (viewers then see the default-language text). The database trigger
 * rejects any entity that does not belong to the caller's restaurant, and RLS limits writers to owner/manager.
 */
export async function saveTranslationsAction(input: SaveTranslationsInput): Promise<ActionResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'v.invalid' };
  const tenant = await getTenant();
  if (!tenant) redirect('/login');
  if (!can(tenant.role, parsed.data.entityType === 'restaurant' ? 'restaurant.update' : 'menu.manage')) {
    return { ok: false, error: 'err.notAllowed' };
  }

  const rid = tenant.restaurant.id;
  const { entityType, entityId } = parsed.data;
  const db = createClient();
  const existing = await db
    .from('content_translations')
    .select('id,field,locale')
    .eq('restaurant_id', rid)
    .eq('entity_type', entityType)
    .eq('entity_id', entityId);
  if (existing.error) return { ok: false, error: 'err.saveFailed' };
  const byKey = new Map((existing.data ?? []).map((r) => [`${r.locale}:${r.field}`, r.id as string]));

  for (const [locale, fields] of Object.entries(parsed.data.values)) {
    if (!isLocale(locale) || locale === tenant.restaurant.default_locale) continue; // default language lives in the base columns
    for (const field of ['name', 'description'] as const) {
      if (entityType === 'restaurant' || field in (fields ?? {})) {
        const value = fields?.[field]?.trim() ?? '';
        const id = byKey.get(`${locale}:${field}`);
        let error: unknown = null;
        if (!value && id) ({ error } = await db.from('content_translations').delete().eq('id', id).eq('restaurant_id', rid));
        else if (value && id) ({ error } = await db.from('content_translations').update({ value, updated_by: tenant.userId }).eq('id', id).eq('restaurant_id', rid));
        else if (value) {
          ({ error } = await db.from('content_translations').insert({
            restaurant_id: rid, entity_type: entityType, entity_id: entityId, field, locale, value, updated_by: tenant.userId,
          }));
        }
        if (error) return { ok: false, error: 'err.saveFailed' };
      }
    }
  }
  revalidatePath('/dashboard', 'layout');
  return { ok: true, message: 'msg.translationsSaved' };
}
