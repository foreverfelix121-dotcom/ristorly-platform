import { describe, expect, it } from 'vitest';
import { branchSchema, onboardingSchema, signUpSchema, slugify } from '@/lib/validation';
import { daysLeft, formatMoney, safeNext } from '@/lib/utils';

describe('slugify', () => {
  it('produces valid slugs', () => {
    expect(slugify('RAVES Restaurant & Bar!')).toBe('raves-restaurant-bar');
    expect(slugify('  Café   Kampala ')).toBe('cafe-kampala');
    expect(slugify('---')).toBe('');
  });
});

describe('onboardingSchema', () => {
  const base = { name: 'Raves', slug: 'raves-kampala' };
  it('accepts a minimal valid payload', () => expect(onboardingSchema.safeParse(base).success).toBe(true));
  it('rejects bad slugs', () => {
    for (const slug of ['ab', 'Has Space', 'double--dash', '-lead', 'trail-', 'UPPER_case']) {
      expect(onboardingSchema.safeParse({ ...base, slug }).success).toBe(false);
    }
  });
  it('rejects invalid phone numbers', () => expect(onboardingSchema.safeParse({ ...base, phone: 'abc' }).success).toBe(false));
  it('accepts Ugandan phone formats', () => expect(onboardingSchema.safeParse({ ...base, phone: '+256 700 000000' }).success).toBe(true));
});

describe('signUpSchema', () => {
  const ok = { fullName: 'Amina K', email: 'A@Example.com', password: 'longpass123', confirmPassword: 'longpass123' };
  it('normalises email', () => {
    const r = signUpSchema.safeParse(ok);
    expect(r.success && r.data.email).toBe('a@example.com');
  });
  it('enforces password rules and match', () => {
    expect(signUpSchema.safeParse({ ...ok, password: 'short1', confirmPassword: 'short1' }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...ok, password: 'allletterspass', confirmPassword: 'allletterspass' }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...ok, confirmPassword: 'different123' }).success).toBe(false);
  });
});

describe('branchSchema', () => {
  it('bounds coordinates', () => {
    expect(branchSchema.safeParse({ name: 'Main', latitude: '0.35', longitude: '32.58' }).success).toBe(true);
    expect(branchSchema.safeParse({ name: 'Main', latitude: '95' }).success).toBe(false);
    expect(branchSchema.safeParse({ name: 'Main', longitude: '-181' }).success).toBe(false);
  });
  it('treats blank coordinates as unset', () => expect(branchSchema.safeParse({ name: 'Main', latitude: '', longitude: '' }).success).toBe(true));
});

describe('safeNext', () => {
  it('blocks open redirects', () => {
    for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', '', null, undefined, 'dashboard']) {
      expect(safeNext(bad as string | null | undefined)).toBe('/dashboard');
    }
    expect(safeNext('/dashboard/team')).toBe('/dashboard/team');
  });
});

describe('formatting helpers', () => {
  it('formats UGX without decimals; null amount renders a dash (callers show "custom pricing")', () => {
    expect(formatMoney(30000)).toMatch(/30,000/);
    expect(formatMoney(null)).toBe('—');
  });
  it('keeps the amount identical in every language (only separators/symbols may change)', () => {
    for (const locale of ['en', 'lg', 'sw']) {
      expect(formatMoney(150000, 'UGX', locale).replace(/\D/g, '')).toBe('150000');
    }
  });
  it('counts trial days and never goes negative', () => {
    const now = new Date('2026-11-03T00:00:00Z');
    expect(daysLeft('2026-11-17T00:00:00Z', now)).toBe(14);
    expect(daysLeft('2026-10-01T00:00:00Z', now)).toBe(0);
    expect(daysLeft(null, now)).toBeNull();
  });
});
