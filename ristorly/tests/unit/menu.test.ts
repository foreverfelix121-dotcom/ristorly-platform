import { describe, expect, it } from 'vitest';
import { CURRENCIES, MAX_PRICE, minorToInput, parseMoneyInput } from '@/lib/money';
import { formatMoney } from '@/lib/utils';
import { getOpenStatus, type OpeningHours } from '@/lib/hours';
import { isItemAvailable, nextLocalMidnight } from '@/lib/availability';
import { isCustomerReachable, isValidPublicUrl, storefrontUrl } from '@/lib/qr-url';
import { categorySchema, itemSchema, storefrontSchema } from '@/lib/menu-validation';
import { can, ROLES } from '@/lib/permissions';
import { pickTranslation } from '@/i18n/content';

describe('money (integers only)', () => {
  it('parses UGX and USD input without floating point', () => {
    expect(parseMoneyInput('12,500', 'UGX')).toBe(12500);
    expect(parseMoneyInput('12500.00', 'UGX')).toBe(12500);
    expect(parseMoneyInput('0', 'UGX')).toBe(0);
    expect(parseMoneyInput('12.50', 'USD')).toBe(1250);
    expect(parseMoneyInput('12.5', 'USD')).toBe(1250);
    expect(parseMoneyInput('19.99', 'USD')).toBe(1999);
    expect(parseMoneyInput('0.07', 'USD')).toBe(7); // classic float trap
  });
  it('rejects ambiguous, negative, fractional-unit and oversized values', () => {
    for (const bad of ['', 'abc', '-5', '12500.5', '1e5', '1.2.3', '99999999999', String(MAX_PRICE + 1)]) {
      expect(parseMoneyInput(bad, 'UGX'), bad).toBeNull();
    }
    expect(parseMoneyInput('12.505', 'USD')).toBeNull();
  });
  it('round-trips for editing', () => {
    for (const c of CURRENCIES) for (const n of [0, 5, 99, 1250, 12500, 1999999]) expect(parseMoneyInput(minorToInput(n, c), c)).toBe(n);
    expect(minorToInput(5, 'USD')).toBe('0.05');
  });
  it('formats minor units and keeps the digits in every language', () => {
    for (const l of ['en', 'lg', 'sw']) {
      expect(formatMoney(12500, 'UGX', l).replace(/\D/g, '')).toBe('12500');
      expect(formatMoney(1999, 'USD', l).replace(/\D/g, '')).toBe('1999');
    }
  });
});

describe('item availability', () => {
  const now = new Date('2026-11-04T10:00:00Z');
  it('is unavailable when switched off or inside a temporary window', () => {
    expect(isItemAvailable({ is_available: false, unavailable_until: null }, now)).toBe(false);
    expect(isItemAvailable({ is_available: true, unavailable_until: '2026-11-04T21:00:00Z' }, now)).toBe(false);
    expect(isItemAvailable({ is_available: true, unavailable_until: '2026-11-04T09:00:00Z' }, now)).toBe(true);
    expect(isItemAvailable({ is_available: true, unavailable_until: null }, now)).toBe(true);
  });
  it('"sold out today" lasts until the next local midnight (Kampala, UTC+3)', () => {
    expect(nextLocalMidnight(new Date('2026-11-03T20:00:00Z'), 'Africa/Kampala').toISOString()).toBe('2026-11-03T21:00:00.000Z');
    expect(nextLocalMidnight(new Date('2026-11-03T21:30:00Z'), 'Africa/Kampala').toISOString()).toBe('2026-11-04T21:00:00.000Z');
  });
});

describe('opening hours', () => {
  const week: OpeningHours = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, [{ open: '08:00', close: '22:00' }]]));
  it('reports open and closed in the restaurant time zone', () => {
    expect(getOpenStatus(week, 'Africa/Kampala', new Date('2026-11-04T10:00:00Z'))).toEqual({ state: 'open', closesAt: '22:00' }); // Wed 13:00 local
    expect(getOpenStatus(week, 'Africa/Kampala', new Date('2026-11-04T20:00:00Z'))).toEqual({ state: 'closed', opensAt: { day: 'thu', time: '08:00' } }); // Wed 23:00 local
    expect(getOpenStatus(week, 'Africa/Kampala', new Date('2026-11-04T03:00:00Z'))).toEqual({ state: 'closed', opensAt: { day: 'wed', time: '08:00' } }); // Wed 06:00 local
  });
  it('handles overnight opening past midnight', () => {
    const late: OpeningHours = { fri: [{ open: '18:00', close: '02:00' }] };
    expect(getOpenStatus(late, 'Africa/Kampala', new Date('2026-11-06T21:30:00Z'))).toEqual({ state: 'open', closesAt: '02:00' }); // Sat 00:30 local
    expect(getOpenStatus(late, 'Africa/Kampala', new Date('2026-11-07T00:00:00Z')).state).toBe('closed'); // Sat 03:00 local
  });
  it('is unknown when no hours were set and closed when every day is closed', () => {
    expect(getOpenStatus(null, 'Africa/Kampala').state).toBe('unknown');
    expect(getOpenStatus({ mon: [], tue: [] }, 'Africa/Kampala', new Date('2026-11-04T10:00:00Z'))).toEqual({ state: 'closed', opensAt: null });
  });
});

describe('QR destinations', () => {
  it('builds the canonical storefront URL and optional branch URL', () => {
    expect(storefrontUrl('https://ristorly.app/', 'raves-kampala')).toBe('https://ristorly.app/r/raves-kampala');
    expect(storefrontUrl('https://ristorly.app', 'raves-kampala', 'abc123def456')).toBe('https://ristorly.app/r/raves-kampala?b=abc123def456');
  });
  it('branch URLs keep the same restaurant path (regeneration never changes it)', () => {
    const a = new URL(storefrontUrl('https://ristorly.app', 'raves', 'tokenone'));
    const b = new URL(storefrontUrl('https://ristorly.app', 'raves', 'tokentwo'));
    expect(a.pathname).toBe(b.pathname);
  });
  it('only allows safe public URLs', () => {
    expect(isValidPublicUrl('https://ristorly.app/r/x')).toBe(true);
    expect(isValidPublicUrl('http://localhost:3000/r/x')).toBe(true);
    for (const bad of ['http://example.com', 'javascript:alert(1)', 'https://user:pw@example.com', 'not a url']) expect(isValidPublicUrl(bad), bad).toBe(false);
    expect(isCustomerReachable('http://localhost:3000/r/x')).toBe(false);
    expect(isCustomerReachable('https://ristorly.app/r/x')).toBe(true);
  });
});

describe('menu validation', () => {
  const base = { categoryId: '11111111-1111-4111-8111-111111111111', name: 'Pilau', price: '12,000', currency: 'UGX' as const };
  it('accepts a valid item and rejects bad prices with field paths', () => {
    expect(itemSchema.safeParse(base).success).toBe(true);
    const bad = itemSchema.safeParse({ ...base, price: '12.5' });
    expect(!bad.success && bad.error.issues[0]).toMatchObject({ path: ['price'], message: 'v.price' });
    const v = itemSchema.safeParse({ ...base, variants: [{ name: 'Large', price: 'abc' }] });
    expect(!v.success && v.error.issues[0]?.path).toEqual(['variants', 0, 'price']);
    const a = itemSchema.safeParse({ ...base, addons: [{ name: 'Cheese', price: '-1' }] });
    expect(!a.success && a.error.issues[0]?.path).toEqual(['addons', 0, 'price']);
  });
  it('rejects empty names, unknown currencies and too many options', () => {
    expect(itemSchema.safeParse({ ...base, name: '  ' }).success).toBe(false);
    expect(itemSchema.safeParse({ ...base, currency: 'XXX' }).success).toBe(false);
    const many = Array.from({ length: 21 }, (_, i) => ({ name: `v${i}`, price: '1' }));
    expect(itemSchema.safeParse({ ...base, variants: many }).success).toBe(false);
  });
  it('validates categories and storefront settings', () => {
    expect(categorySchema.safeParse({ name: '' }).success).toBe(false);
    expect(categorySchema.safeParse({ name: 'Drinks' }).success).toBe(true);
    const hours = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, { closed: false, open: '08:00', close: '22:00' }]));
    expect(storefrontSchema.safeParse({ isPublished: true, whatsapp: '+256 700 000000', hours }).success).toBe(true);
    expect(storefrontSchema.safeParse({ isPublished: true, whatsapp: '0700000000', hours }).success).toBe(false);
    expect(storefrontSchema.safeParse({ isPublished: true, hours: { ...hours, mon: { closed: false, open: '8am', close: '22:00' } } }).success).toBe(false);
  });
});

describe('menu permissions', () => {
  it('only owner and manager manage the menu and QR codes; every role can view the menu', () => {
    expect(ROLES.filter((r) => can(r, 'menu.manage'))).toEqual(['owner', 'manager']);
    expect(ROLES.filter((r) => can(r, 'qr.manage'))).toEqual(['owner', 'manager']);
    expect(ROLES.every((r) => can(r, 'menu.view'))).toBe(true);
  });
});

describe('menu translations', () => {
  const rows = [
    { entity_type: 'menu_category', entity_id: 'c1', field: 'name', locale: 'sw', value: 'Vinywaji' },
    { entity_type: 'menu_item', entity_id: 'i1', field: 'description', locale: 'sw', value: 'Wali wa viungo' },
  ];
  it('returns owner text for the viewer language and falls back to the default text', () => {
    expect(pickTranslation(rows, 'menu_category', 'c1', 'name', 'sw', 'Drinks')).toBe('Vinywaji');
    expect(pickTranslation(rows, 'menu_category', 'c1', 'name', 'lg', 'Drinks')).toBe('Drinks');
    expect(pickTranslation(rows, 'menu_item', 'i1', 'description', 'sw', 'Spiced rice')).toBe('Wali wa viungo');
    expect(pickTranslation(rows, 'menu_item', 'i1', 'name', 'sw', 'Pilau')).toBe('Pilau');
  });
});
