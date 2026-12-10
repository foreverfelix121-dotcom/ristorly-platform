import Link from 'next/link';
import { SignUpForm } from '@/components/forms/auth-forms';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('auth.createAccount') });

export default function RegisterPage() {
  const { t } = getT();
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">{t('auth.registerTitle')}</h1>
      <p className="mb-5 text-sm text-muted">{t('auth.registerIntro')}</p>
      <SignUpForm />
      <p className="mt-5 text-center text-sm text-muted">
        {t('auth.haveAccount')} <Link href="/login" className="text-gold-dark underline-offset-2 hover:underline">{t('auth.signIn')}</Link>
      </p>
    </>
  );
}
