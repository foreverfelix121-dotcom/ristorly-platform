import Link from 'next/link';
import { SignInForm } from '@/components/forms/auth-forms';
import { Alert } from '@/components/ui/misc';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('auth.signIn') });

export default function LoginPage({ searchParams }: { searchParams: { next?: string; error?: string } }) {
  const { t } = getT();
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">{t('auth.signIn')}</h1>
      <p className="mb-5 text-sm text-muted">{t('auth.signInIntro')}</p>
      {searchParams.error === 'link' && (
        <div className="mb-4"><Alert kind="error">{t('err.linkInvalid')}</Alert></div>
      )}
      <SignInForm next={searchParams.next} />
      <p className="mt-5 text-center text-sm text-muted">
        {t('auth.newHere')} <Link href="/register" className="text-gold-dark underline-offset-2 hover:underline">{t('auth.createAccount')}</Link>
      </p>
    </>
  );
}
