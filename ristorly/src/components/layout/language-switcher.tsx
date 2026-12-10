'use client';

import { useId, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Globe } from 'lucide-react';
import { setLocaleAction } from '@/actions/locale';
import { LOCALE_META, selectableLocales } from '@/i18n/config';
import { useT } from '@/i18n/client';

/** Native <select>: keyboard + screen-reader accessible and light on low-end devices. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { t, locale } = useT();
  const id = useId();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <div className={className}>
      <label htmlFor={id} className="sr-only">{t('lang.label')}</label>
      <div className="relative flex items-center">
        <Globe className="pointer-events-none absolute left-2 h-4 w-4 text-muted" aria-hidden />
        <select
          id={id}
          value={locale}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value;
            start(async () => {
              await setLocaleAction(next);
              router.refresh();
            });
          }}
          className="h-10 rounded border border-line bg-surface pl-8 pr-2 text-sm text-ink focus:border-gold disabled:opacity-60"
        >
          {selectableLocales().map((code) => (
            <option key={code} value={code}>
              {LOCALE_META[code].nativeName}{LOCALE_META[code].reviewed ? '' : ` (${t('lang.draftTag')})`}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
