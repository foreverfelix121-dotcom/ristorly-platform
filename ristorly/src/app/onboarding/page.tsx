import { redirect } from 'next/navigation';
import { Brand } from '@/components/layout/brand';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { OnboardingForm } from '@/components/forms/onboarding-form';
import { getTenant, getUser } from '@/lib/auth/context';
import { getT, pageTitle } from '@/i18n/server';

export const generateMetadata = () => ({ title: pageTitle('onboarding.title') });

export default async function OnboardingPage() {
  if (!(await getUser())) redirect('/login');
  if (await getTenant()) redirect('/dashboard');
  const { t } = getT();
  return (
    <main className="flex min-h-dvh flex-col items-center px-4 py-10">
      <div className="flex w-full max-w-lg items-center justify-between">
        <Brand />
        <LanguageSwitcher />
      </div>
      <div className="mt-8 w-full max-w-lg rounded-lg border border-line bg-surface p-6">
        <h1 className="text-xl font-semibold">{t('onboarding.title')}</h1>
        <p className="mb-5 mt-1 text-sm text-muted">{t('onboarding.intro')}</p>
        <OnboardingForm />
      </div>
    </main>
  );
}
