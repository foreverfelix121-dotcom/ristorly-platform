import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { I18nProvider } from '@/i18n/client';
import { getOverrides } from '@/i18n/messages';
import { getLocale, getT } from '@/i18n/server';

export function generateMetadata(): Metadata {
  const { t } = getT();
  return { title: { default: t('app.title'), template: '%s' }, description: t('app.description') };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#F8FAFC' };

export default function RootLayout({ children }: { children: ReactNode }) {
  const locale = getLocale();
  return (
    <html lang={locale}>
      <body>
        <I18nProvider locale={locale} overrides={getOverrides(locale)}>{children}</I18nProvider>
      </body>
    </html>
  );
}
