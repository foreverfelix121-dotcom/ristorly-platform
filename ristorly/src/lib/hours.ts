import { z } from 'zod';

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = (typeof DAYS)[number];
export interface Interval { open: string; close: string }
export type OpeningHours = Partial<Record<Day, Interval[]>>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'v.time');
export const openingHoursSchema = z.record(
  z.enum(DAYS),
  z.array(z.object({ open: time, close: time })).max(3),
);

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** An interval whose close is <= open runs past midnight (e.g. 18:00-02:00). "00:00" as close means end of day. */
const span = (i: Interval): [number, number] => {
  const o = toMin(i.open);
  let c = toMin(i.close);
  if (c === 0 && o > 0) c = 1440;
  else if (c <= o) c += 1440;
  return [o, c];
};

const WEEKDAY_INDEX: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

function localParts(now: Date, timeZone: string): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '0';
  return { day: WEEKDAY_INDEX[get('weekday')] ?? 0, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

export type OpenStatus =
  | { state: 'unknown' }
  | { state: 'open'; closesAt: string }
  | { state: 'closed'; opensAt: { day: Day; time: string } | null };

export function getOpenStatus(hours: OpeningHours | null | undefined, timeZone: string, now: Date = new Date()): OpenStatus {
  if (!hours || Object.keys(hours).length === 0) return { state: 'unknown' };
  const { day, minutes } = localParts(now, timeZone);
  const hhmm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  // Overnight spill from yesterday
  const yesterday = hours[DAYS[(day + 6) % 7]!] ?? [];
  for (const i of yesterday) {
    const [, c] = span(i);
    if (c > 1440 && minutes < c - 1440) return { state: 'open', closesAt: hhmm(c) };
  }
  for (const i of hours[DAYS[day]!] ?? []) {
    const [o, c] = span(i);
    if (minutes >= o && minutes < c) return { state: 'open', closesAt: hhmm(c) };
  }
  // Next opening within the coming week
  for (let offset = 0; offset < 8; offset++) {
    const d = DAYS[(day + offset) % 7]!;
    const starts = (hours[d] ?? []).map((i) => span(i)[0]).sort((a, b) => a - b);
    const next = starts.find((s) => offset > 0 || s > minutes);
    if (next !== undefined) return { state: 'closed', opensAt: { day: d, time: hhmm(next) } };
  }
  return { state: 'closed', opensAt: null };
}

/** Localised weekday name ("Monday" / "Jumatatu"); falls back to English if the runtime lacks the locale. */
export function dayLabel(day: Day, locale: string, style: 'long' | 'short' = 'long'): string {
  const ref = new Date(Date.UTC(2024, 0, 1 + DAYS.indexOf(day))); // 2024-01-01 is a Monday
  const tag = Intl.DateTimeFormat.supportedLocalesOf([locale]).length ? locale : 'en';
  return new Intl.DateTimeFormat(tag, { weekday: style, timeZone: 'UTC' }).format(ref);
}
