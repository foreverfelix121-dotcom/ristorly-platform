import Link from 'next/link';
import { CheckCircle2, Circle } from 'lucide-react';
import { Alert, Card, EmptyState, PageHeader, Stat } from '@/components/ui/misc';
import { requireTenant } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { can } from '@/lib/permissions';
import { daysLeft } from '@/lib/utils';
import { getT, pageTitle } from '@/i18n/server';
import type { Branch, Subscription } from '@/types/db';

export const generateMetadata = () => ({ title: pageTitle('nav.overview') });

export default async function OverviewPage({ searchParams }: { searchParams: { forbidden?: string } }) {
  const { restaurant, role } = await requireTenant();
  const { t, tp } = getT();
  const db = createClient();
  const rid = restaurant.id;

  const menuCount = can(role, 'menu.view')
    ? await db.from('menu_items').select('id', { count: 'exact', head: true }).eq('restaurant_id', rid).is('archived_at', null)
    : null;
  const [branches, members, sub] = await Promise.all([
    db.from('branches').select('id,latitude,longitude,address_line,is_primary').eq('restaurant_id', rid).is('deleted_at', null),
    can(role, 'team.view')
      ? db.from('restaurant_members').select('id', { count: 'exact', head: true }).eq('restaurant_id', rid).eq('is_active', true)
      : Promise.resolve(null),
    can(role, 'subscription.view')
      ? db.from('subscriptions').select('status,trial_ends_at,current_period_end,plans(name,code,price_amount,currency_code)').eq('restaurant_id', rid).maybeSingle()
      : Promise.resolve(null),
  ]);

  const branchRows = (branches.data ?? []) as Pick<Branch, 'id' | 'latitude' | 'longitude' | 'address_line' | 'is_primary'>[];
  const subscription = (sub?.data ?? null) as unknown as Subscription | null;
  const trialDays = subscription?.status === 'trialing' ? daysLeft(subscription.trial_ends_at) : null;

  const checklist = [
    { done: Boolean(restaurant.phone), label: t('overview.todoPhone'), href: '/dashboard/settings', show: can(role, 'restaurant.update') },
    { done: branchRows.some((b) => b.address_line), label: t('overview.todoAddress'), href: '/dashboard/branches', show: can(role, 'branch.manage') },
    { done: branchRows.some((b) => b.latitude !== null && b.longitude !== null), label: t('overview.todoCoords'), href: '/dashboard/branches', show: can(role, 'branch.manage') },
    { done: (menuCount?.count ?? 0) > 0, label: t('overview.todoMenu'), href: '/dashboard/menu', show: can(role, 'menu.manage') },
    { done: restaurant.is_published, label: t('overview.todoPublish'), href: '/dashboard/settings', show: can(role, 'restaurant.update') },
  ].filter((c) => c.show);

  return (
    <>
      <PageHeader title={t('nav.overview')} description={t('overview.welcome', { name: restaurant.name })} />
      {searchParams.forbidden && <div className="mb-4"><Alert kind="error">{t('err.noAccess')}</Alert></div>}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label={t('overview.branches')} value={branches.data ? branchRows.length : '—'} />
        {members && <Stat label={t('overview.activeTeam')} value={members.count ?? '—'} />}
        {subscription && (
          <Stat
            label={t('overview.plan')}
            value={subscription.plans?.name ?? '—'}
            note={trialDays !== null ? tp('overview.trialDays', trialDays) : t('overview.status', { status: t(`sub.status.${subscription.status}`) })}
          />
        )}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">{t('overview.ordersRevenue')}</h2>
          <div className="mt-3">
            <EmptyState title={t('overview.emptyTitle')}>{t('overview.emptyBody')}</EmptyState>
          </div>
        </Card>
        {checklist.length > 0 && (
          <Card>
            <h2 className="font-semibold">{t('overview.finishSetup')}</h2>
            <ul className="mt-3 space-y-2">
              {checklist.map((c) => (
                <li key={c.label} className="flex items-center gap-2 text-sm">
                  {c.done ? <CheckCircle2 className="h-4 w-4 text-success" aria-label={t('common.done')} /> : <Circle className="h-4 w-4 text-muted" aria-label={t('common.todo')} />}
                  {c.done ? <span className="text-muted line-through">{c.label}</span> : <Link href={c.href} className="hover:underline">{c.label}</Link>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
