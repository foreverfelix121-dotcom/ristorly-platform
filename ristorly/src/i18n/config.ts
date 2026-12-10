// Single source of truth for supported languages. To add a language:
//   1. add its code here and to LOCALE_META
//   2. create src/i18n/messages/<code>.ts (partial is fine; English fills gaps)
//   3. insert a row into public.languages (new migration)
export const LOCALES = ['en', 'lg', 'sw'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE = 'ristorly_locale';

export const LOCALE_META: Record<Locale, { name: string; nativeName: string; reviewed: boolean }> = {
  en: { name: 'English', nativeName: 'English', reviewed: true },
  // Draft translations: NOT yet reviewed by fluent speakers. Do not treat as production quality.
  lg: { name: 'Luganda', nativeName: 'Oluganda', reviewed: false },
  sw: { name: 'Swahili', nativeName: 'Kiswahili', reviewed: false },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** Locales offered in the UI. Set NEXT_PUBLIC_HIDE_UNREVIEWED_LOCALES=true to ship only reviewed languages. */
export function selectableLocales(): Locale[] {
  const hide = process.env.NEXT_PUBLIC_HIDE_UNREVIEWED_LOCALES === 'true';
  return LOCALES.filter((l) => !hide || LOCALE_META[l].reviewed);
}

/** Pick the best supported locale from an Accept-Language header. */
export function negotiateLocale(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const wanted = header
    .split(',')
    .map((part) => {
      const [tag = '', q] = part.trim().split(';q=');
      return { primary: tag.toLowerCase().split('-')[0] ?? '', q: q ? Number(q) : 1 };
    })
    .filter((x) => x.primary && !Number.isNaN(x.q))
    .sort((a, b) => b.q - a.q);
  const allowed = selectableLocales();
  for (const w of wanted) {
    const hit = allowed.find((l) => l === w.primary);
    if (hit) return hit;
  }
  return DEFAULT_LOCALE;
}
