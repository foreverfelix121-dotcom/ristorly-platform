// Money is ALWAYS an integer in the currency's minor unit (UGX: shillings, USD: cents).
// Parsing and arithmetic use integers/strings only; floats appear solely in display formatting.
export const CURRENCIES = ['UGX', 'KES', 'TZS', 'RWF', 'USD'] as const;
export type Currency = (typeof CURRENCIES)[number];
const EXPONENT: Record<Currency, number> = { UGX: 0, KES: 2, TZS: 2, RWF: 0, USD: 2 };
export const MAX_PRICE = 1_000_000_000;

export const isCurrency = (v: unknown): v is Currency => typeof v === 'string' && (CURRENCIES as readonly string[]).includes(v);
export const currencyExponent = (code: string): number => (isCurrency(code) ? EXPONENT[code] : 2);

/** "12,500" -> 12500 (UGX); "12.50" -> 1250 (USD). Returns null for anything ambiguous, negative or too large. */
export function parseMoneyInput(input: string, currency: string): number | null {
  const exp = currencyExponent(currency);
  const m = /^(\d{1,10})(?:\.(\d+))?$/.exec(input.trim().replace(/[,\s]/g, ''));
  if (!m) return null;
  const whole = m[1]!;
  const frac = m[2] ?? '';
  if (frac.length > exp && /[1-9]/.test(frac.slice(exp))) return null; // no sub-unit precision
  const minor = Number(whole + frac.slice(0, exp).padEnd(exp, '0'));
  return Number.isSafeInteger(minor) && minor <= MAX_PRICE ? minor : null;
}

/** 1250 (USD) -> "12.50"; 12500 (UGX) -> "12500". For editing fields; pure string/integer maths. */
export function minorToInput(amount: number, currency: string): string {
  const exp = currencyExponent(currency);
  if (exp === 0) return String(amount);
  const s = String(amount).padStart(exp + 1, '0');
  return `${s.slice(0, -exp)}.${s.slice(-exp)}`;
}
