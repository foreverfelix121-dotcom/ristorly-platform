import Link from 'next/link';
import { getT } from '@/i18n/server';

export default function NotFound() {
  const { t } = getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <h1 className="text-xl font-semibold">{t('notFound.title')}</h1>
      <p className="mt-1 text-sm text-muted">{t('notFound.body')}</p>
      <Link href="/" className="mt-4 text-sm text-gold-dark hover:underline">{t('notFound.home')}</Link>
    </main>
  );
}
