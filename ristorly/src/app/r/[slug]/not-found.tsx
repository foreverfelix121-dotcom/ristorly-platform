import { getT } from '@/i18n/server';

export default function StorefrontNotFound() {
  const { t } = getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <h1 className="text-xl font-semibold">{t('store.notFoundTitle')}</h1>
      <p className="mt-1 text-sm text-muted">{t('store.notFoundBody')}</p>
    </main>
  );
}
