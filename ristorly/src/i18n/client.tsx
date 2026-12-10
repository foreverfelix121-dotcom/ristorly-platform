'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Locale } from './config';
import { createTranslator, type Overrides, type Translator } from './translate';

const Ctx = createContext<Translator | null>(null);

export function I18nProvider({ locale, overrides, children }: { locale: Locale; overrides: Overrides; children: ReactNode }) {
  const value = useMemo(() => createTranslator(locale, overrides), [locale, overrides]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT(): Translator {
  const v = useContext(Ctx);
  if (!v) throw new Error('useT must be used inside <I18nProvider>');
  return v;
}
