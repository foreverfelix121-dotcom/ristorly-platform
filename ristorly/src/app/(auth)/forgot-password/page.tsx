import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/forms/auth-forms';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('auth.resetTitle') });

export default function ForgotPasswordPage() {
  const { t } = getT();
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">{t('auth.resetTitle')}</h1>
      <p className="mb-5 text-sm text-muted">{t('auth.resetIntro')}</p>
      <ForgotPasswordForm />
      <p className="mt-5 text-center text-sm"><Link href="/login" className="text-gold-dark underline-offset-2 hover:underline">{t('auth.backToSignIn')}</Link></p>
    </>
  );
}
