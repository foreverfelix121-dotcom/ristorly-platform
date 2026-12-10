import clsx, { type ClassValue } from 'clsx';
import { currencyExponent } from '@/lib/money';

export const cn = (...inputs: ClassValue[]) => clsx(inputs);

/** Language changes presentation only (separators, month names); the stored integer amount and instant never change. */
function localeTag(locale: string): string {
  const tag = locale === 'en' ? 'en-UG' : locale;
  return Intl.NumberFormat.supportedLocalesOf([tag]).length ? tag : 'en-UG';
}

/** Amounts are integers in the currency's minor unit. Division below is for DISPLAY only. */
export function formatMoney(amount: number | null | undefined, currency = 'UGX', locale = 'en'): string {
  if (amount == null) return '—';
  const exp = currencyExponent(currency);
  return new Intl.NumberFormat(localeTag(locale), {
    style: 'currency',
    currency,
    minimumFractionDigits: exp,
    maximumFractionDigits: exp,
  }).format(amount / 10 ** exp);
}

export function daysLeft(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

export function formatDate(iso: string | null | undefined, timeZone = 'Africa/Kampala', locale = 'en'): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(localeTag(locale), { dateStyle: 'medium', timeZone }).format(new Date(iso));
}

/** Only same-site relative paths; blocks open redirects such as //evil.com or /\evil.com. */
export function safeNext(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  return next;
}
