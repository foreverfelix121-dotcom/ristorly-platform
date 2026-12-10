'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CreditCard, LayoutDashboard, QrCode, Settings, Store, UtensilsCrossed, Users, type LucideIcon } from 'lucide-react';
import { can, type Permission, type Role } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/messages/en';

interface Item { href: string; labelKey: MessageKey; icon: LucideIcon; permission: Permission }

// Only implemented modules appear here. Add an entry when a module ships.
const ITEMS: Item[] = [
  { href: '/dashboard', labelKey: 'nav.overview', icon: LayoutDashboard, permission: 'dashboard.view' },
  { href: '/dashboard/menu', labelKey: 'nav.menu', icon: UtensilsCrossed, permission: 'menu.view' },
  { href: '/dashboard/qr', labelKey: 'nav.qr', icon: QrCode, permission: 'qr.manage' },
  { href: '/dashboard/branches', labelKey: 'nav.branches', icon: Store, permission: 'branch.view' },
  { href: '/dashboard/team', labelKey: 'nav.team', icon: Users, permission: 'team.view' },
  { href: '/dashboard/subscription', labelKey: 'nav.subscription', icon: CreditCard, permission: 'subscription.view' },
  { href: '/dashboard/settings', labelKey: 'nav.settings', icon: Settings, permission: 'restaurant.update' },
];

export function NavLinks({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useT();
  return (
    <nav aria-label={t('nav.main')} className="space-y-1">
      {ITEMS.filter((i) => can(role, i.permission)).map(({ href, labelKey, icon: Icon }) => {
        const active = href === '/dashboard' ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-10 items-center gap-3 rounded px-3 text-sm transition-colors duration-150',
              active ? 'bg-gold-soft font-medium text-ink' : 'text-muted hover:bg-line/60 hover:text-ink',
            )}
          >
            <Icon className={cn('h-4 w-4', active && 'text-gold-dark')} aria-hidden />
            {t(labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
