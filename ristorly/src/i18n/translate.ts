import { DEFAULT_LOCALE, type Locale } from './config';
import { en, type MessageKey } from './messages/en';

export type Params = Record<string, string | number>;
export type Overrides = Partial<Record<string, string>>;
export type PluralBase = 'overview.trialDays' | 'sub.daysLeft';

export function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/** Pure translator: locale overrides first, then English, then the key itself. */
export function createTranslator(locale: Locale, overrides: Overrides = {}) {
  const base = en as Record<string, string>;
  const lookup = (key: string) => overrides[key] ?? base[key] ?? key;

  const t = (key: MessageKey, params?: Params) => interpolate(lookup(key), params);

  const tp = (key: PluralBase, count: number, params?: Params) => {
    const category = new Intl.PluralRules(locale === DEFAULT_LOCALE ? 'en' : locale).select(count);
    const suffix = category === 'one' ? 'one' : 'other';
    return interpolate(lookup(`${key}.${suffix}`), { count, ...params });
  };

  /** Translate a validation/action message key; unknown strings (e.g. raw Zod defaults) become a generic message. */
  const err = (message?: string): string | undefined => {
    if (!message) return undefined;
    return message in base ? t(message as MessageKey) : t('v.invalid');
  };

  return { locale, t, tp, err };
}
export type Translator = ReturnType<typeof createTranslator>;
