import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, negotiateLocale, selectableLocales, type Locale } from './config';
import { getOverrides } from './messages';
import { createTranslator } from './translate';

/** cookie (explicit choice, mirrored from profile at sign-in) -> Accept-Language -> English */
export const getLocale = cache((): Locale => {
  const saved = cookies().get(LOCALE_COOKIE)?.value;
  if (isLocale(saved) && selectableLocales().includes(saved)) return saved;
  return negotiateLocale(headers().get('accept-language')) ?? DEFAULT_LOCALE;
});

export const getT = cache(() => {
  const locale = getLocale();
  return createTranslator(locale, getOverrides(locale));
});

/** For generateMetadata: "<Translated page> · Ristorly". */
export function pageTitle(key: import('./messages/en').MessageKey): string {
  return `${getT().t(key)} · Ristorly`;
}
