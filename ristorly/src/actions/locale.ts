'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { LOCALE_COOKIE, isLocale, selectableLocales } from '@/i18n/config';
import type { ActionResult } from '@/lib/validation';

/** Saves the language on this device (cookie) and, when signed in, on the user's profile. */
export async function setLocaleAction(locale: string): Promise<ActionResult> {
  if (!isLocale(locale) || !selectableLocales().includes(locale)) return { ok: false, error: 'v.invalid' };

  cookies().set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });

  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    // RLS + column grant: a user can only change their own profile.locale.
    const { error } = await supabase.from('profiles').update({ locale }).eq('id', data.user.id);
    if (error) return { ok: false, error: 'err.saveFailed' };
  }
  revalidatePath('/', 'layout');
  return { ok: true };
}
