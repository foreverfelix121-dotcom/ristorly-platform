export interface AvailabilityFields {
  is_available: boolean;
  unavailable_until: string | null;
}

/** Available now = switched on AND not inside a temporary "unavailable until" window. */
export function isItemAvailable(item: AvailabilityFields, now: Date = new Date()): boolean {
  if (!item.is_available) return false;
  return !item.unavailable_until || new Date(item.unavailable_until).getTime() <= now.getTime();
}

function tzOffsetMs(date: Date, timeZone: string): number {
  const p = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(date);
  const g = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(date.getTime() / 1000) * 1000;
}

/** The next local midnight in the restaurant's time zone (used by "sold out for today"). */
export function nextLocalMidnight(now: Date, timeZone: string): Date {
  const offset = tzOffsetMs(now, timeZone);
  const local = new Date(now.getTime() + offset);
  const utcMidnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1);
  return new Date(utcMidnight - offset);
}
