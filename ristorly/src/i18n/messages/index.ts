import type { Locale } from '../config';
import type { Overrides } from '../translate';
import { lg } from './lg';
import { sw } from './sw';

const catalog: Record<Locale, Overrides> = { en: {}, lg, sw };

/** Only the locale's own strings; English is the built-in fallback. */
export const getOverrides = (locale: Locale): Overrides => catalog[locale] ?? {};
