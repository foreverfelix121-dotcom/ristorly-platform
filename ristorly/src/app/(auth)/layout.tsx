import type { ReactNode } from 'react';
import { Brand } from '@/components/layout/brand';
import { LanguageSwitcher } from '@/components/layout/language-switcher';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center px-4 py-10">
      <div className="flex w-full max-w-sm items-center justify-between">
        <Brand />
        <LanguageSwitcher />
      </div>
      <div className="mt-8 w-full max-w-sm rounded-lg border border-line bg-surface p-6">{children}</div>
    </main>
  );
}
