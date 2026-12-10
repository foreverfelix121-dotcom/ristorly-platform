import Link from 'next/link';
import { Brand } from '@/components/layout/brand';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { getUser } from '@/lib/auth/context';
import { getT } from '@/i18n/server';

export default async function HomePage() {
  const user = await getUser();
  const { t } = getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col px-5 py-8">
      <header className="flex items-center justify-between gap-3">
        <Brand />
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <Link href={user ? '/dashboard' : '/login'} className="text-sm font-medium text-ink hover:underline">
            {user ? t('home.openDashboard') : t('auth.signIn')}
          </Link>
        </div>
      </header>
      <section className="my-auto py-16">
        <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{t('home.headline')}</h1>
        <p className="mt-4 max-w-xl text-muted">{t('home.body')} {t('app.tagline')}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/register" className="inline-flex min-h-10 items-center rounded bg-success px-5 text-sm font-medium text-white hover:bg-[#126f58]">
            {t('home.startTrial')}
          </Link>
          <Link href="/login" className="inline-flex min-h-10 items-center rounded border border-line bg-surface px-5 text-sm font-medium hover:bg-canvas">
            {t('auth.signIn')}
          </Link>
        </div>
      </section>
    </main>
  );
}
