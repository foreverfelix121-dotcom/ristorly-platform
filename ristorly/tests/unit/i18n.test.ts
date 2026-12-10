import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/messages/en';
import { lg } from '@/i18n/messages/lg';
import { sw } from '@/i18n/messages/sw';
import { createTranslator } from '@/i18n/translate';
import { LOCALES, LOCALE_META, negotiateLocale } from '@/i18n/config';
import { pickTranslation } from '@/i18n/content';
import { signUpSchema } from '@/lib/validation';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('dictionaries', () => {
  for (const [code, dict] of [['lg', lg], ['sw', sw]] as const) {
    it(`${code} only uses known keys and keeps English placeholders`, () => {
      for (const [key, value] of Object.entries(dict)) {
        expect(key in en, `unknown key ${key}`).toBe(true);
        expect(placeholders(value as string), key).toEqual(placeholders((en as Record<string, string>)[key]!));
      }
    });
  }
  it('every supported locale has metadata and unreviewed locales are flagged', () => {
    for (const l of LOCALES) expect(LOCALE_META[l]).toBeDefined();
    expect(LOCALE_META.en.reviewed).toBe(true);
    expect(LOCALE_META.lg.reviewed).toBe(false);
    expect(LOCALE_META.sw.reviewed).toBe(false);
  });
});

describe('translator', () => {
  it('uses the locale string, then falls back to English, then the key', () => {
    const sT = createTranslator('sw', sw);
    expect(sT.t('nav.settings')).toBe('Mipangilio');
    const lT = createTranslator('lg', lg);
    expect(lT.t('nav.overview')).toBe(en['nav.overview']); // missing in lg -> English
    expect(lT.t('nav.settings')).toBe('Enteekateeka');
  });
  it('interpolates placeholders and handles plurals', () => {
    const t = createTranslator('en');
    expect(t.t('overview.welcome', { name: 'Raves' })).toBe('Welcome to Raves.');
    expect(t.tp('overview.trialDays', 1)).toContain('1 day left');
    expect(t.tp('overview.trialDays', 5)).toContain('5 days left');
  });
  it('translates validation keys and hides unknown raw messages', () => {
    const t = createTranslator('sw', sw);
    const r = signUpSchema.safeParse({ fullName: 'A', email: 'bad', password: 'x', confirmPassword: 'y' });
    expect(r.success).toBe(false);
    if (!r.success) {
      for (const issue of r.error.issues) {
        const shown = t.err(issue.message)!;
        expect(shown).toBeTruthy();
        expect(shown).not.toMatch(/^v\./);
      }
    }
    expect(t.err('Required')).toBe(sw['v.invalid']);
    expect(t.err(undefined)).toBeUndefined();
  });
});

describe('negotiateLocale', () => {
  it('picks the best supported language from Accept-Language', () => {
    expect(negotiateLocale('sw-KE,sw;q=0.9,en;q=0.5')).toBe('sw');
    expect(negotiateLocale('fr-FR,lg;q=0.8')).toBe('lg');
    expect(negotiateLocale('fr-FR')).toBe('en');
    expect(negotiateLocale(null)).toBe('en');
  });
});

describe('owner-entered content', () => {
  const rows = [
    { entity_type: 'menu_item', entity_id: 'i1', field: 'name', locale: 'sw', value: 'Pilau' },
    { entity_type: 'menu_item', entity_id: 'i1', field: 'name', locale: 'lg', value: '  ' },
  ];
  it('returns the owner translation, else the default-language text (never machine-translated)', () => {
    expect(pickTranslation(rows, 'menu_item', 'i1', 'name', 'sw', 'Spiced rice')).toBe('Pilau');
    expect(pickTranslation(rows, 'menu_item', 'i1', 'name', 'lg', 'Spiced rice')).toBe('Spiced rice');
    expect(pickTranslation(rows, 'menu_item', 'i2', 'name', 'sw', 'Tea')).toBe('Tea');
  });
});
