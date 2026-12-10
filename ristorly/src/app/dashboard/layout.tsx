import type { ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { Brand } from '@/components/layout/brand';
import { NavLinks } from '@/components/layout/nav';
import { MobileNav } from '@/components/layout/mobile-nav';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { Badge } from '@/components/ui/misc';
import { signOutAction } from '@/actions/auth';
import { requireTenant } from '@/lib/auth/context';
import { getT } from '@/i18n/server';

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { restaurant, role, email } = await requireTenant();
  const { t } = getT();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="hidden border-r border-line bg-surface p-4 lg:block">
        <div className="mb-6 px-1"><Brand href="/dashboard" /></div>
        <NavLinks role={role} />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/95 px-4 backdrop-blur">
          <MobileNav role={role} restaurantName={restaurant.name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{restaurant.name}</p>
            <p className="truncate text-xs text-muted">{email}</p>
          </div>
          <Badge tone="gold">{t(`role.${role}`)}</Badge>
          <LanguageSwitcher />
          <form action={signOutAction}>
            <button type="submit" aria-label={t('nav.signOut')} title={t('nav.signOut')} className="flex h-10 w-10 items-center justify-center rounded text-muted hover:bg-line/60 hover:text-ink">
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </form>
        </header>
        <main className="mx-auto w-full max-w-6xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
