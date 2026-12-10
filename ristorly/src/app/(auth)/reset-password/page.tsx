import { ResetPasswordForm } from '@/components/forms/auth-forms';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('auth.newPasswordTitle') });

export default function ResetPasswordPage() {
  const { t } = getT();
  return (
    <>
      <h1 className="mb-5 text-xl font-semibold">{t('auth.newPasswordTitle')}</h1>
      <ResetPasswordForm />
    </>
  );
}
