'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { NavLinks } from './nav';
import type { Role } from '@/lib/permissions';
import { useT } from '@/i18n/client';

export function MobileNav({ role, restaurantName }: { role: Role; restaurantName: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { t } = useT();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('nav.openMenu')}
        aria-expanded={open}
        className="flex h-10 w-10 items-center justify-center rounded text-ink hover:bg-line/60"
      >
        <Menu className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={t('nav.menu')}>
          <button type="button" aria-label={t('nav.closeMenu')} onClick={() => setOpen(false)} className="absolute inset-0 bg-ink/30" />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] border-r border-line bg-surface p-4">
            <div className="mb-4 flex items-center justify-between">
              <span className="truncate font-semibold">{restaurantName}</span>
              <button type="button" onClick={() => setOpen(false)} aria-label={t('nav.closeMenu')} className="flex h-10 w-10 items-center justify-center rounded hover:bg-line/60">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <NavLinks role={role} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
