import { Alert, Badge, Card, PageHeader } from '@/components/ui/misc';
import { requirePermission } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { daysLeft, formatDate, formatMoney } from '@/lib/utils';
import { getT, pageTitle } from '@/i18n/server';
import type { Plan, Subscription } from '@/types/db';

export const generateMetadata = () => ({ title: pageTitle('nav.subscription') });

export default async function SubscriptionPage() {
  const { restaurant } = await requirePermission('subscription.view');
  const { t, tp, locale } = getT();
  const db = createClient();
  const [subRes, plansRes] = await Promise.all([
    db.from('subscriptions').select('status,trial_ends_at,current_period_end,plans(name,code,price_amount,currency_code)').eq('restaurant_id', restaurant.id).maybeSingle(),
    db.from('plans').select('id,code,name,price_amount,currency_code,limits,sort_order').order('sort_order'),
  ]);
  const sub = subRes.data as unknown as Subscription | null;
  const plans = (plansRes.data ?? []) as unknown as Plan[];
  const trial = sub?.status === 'trialing' ? daysLeft(sub.trial_ends_at) : null;
  const date = (iso: string | null) => formatDate(iso, restaurant.timezone, locale);

  return (
    <>
      <PageHeader title={t('nav.subscription')} description={t('sub.intro')} />
      <Card>
        {sub ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-lg font-semibold">{t('sub.planName', { name: sub.plans?.name ?? '—' })}</p>
              <p className="text-sm text-muted">
                {trial !== null
                  ? `${t('sub.trialEnds', { date: date(sub.trial_ends_at) })} ${tp('sub.daysLeft', trial)}`
                  : t('sub.periodEnds', { date: date(sub.current_period_end) })}
              </p>
            </div>
            <Badge tone={sub.status === 'trialing' || sub.status === 'active' ? 'success' : 'danger'}>{t(`sub.status.${sub.status}`)}</Badge>
          </div>
        ) : <Alert kind="error">{t('sub.none')}</Alert>}
      </Card>
      <h2 className="mb-3 mt-6 font-semibold">{t('sub.plans')}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => (
          <Card key={p.id}>
            <p className="font-semibold">{p.name} {sub?.plans?.code === p.code && <Badge tone="gold">{t('sub.current')}</Badge>}</p>
            <p className="mt-1 text-lg">
              {p.price_amount === null ? t('sub.custom') : <>{formatMoney(p.price_amount, p.currency_code, locale)}<span className="text-sm text-muted"> {t('sub.perMonth')}</span></>}
            </p>
            <p className="mt-2 text-xs text-muted">{p.limits.branches ? t('sub.limits', { branches: p.limits.branches, staff: p.limits.staff ?? 0 }) : t('sub.tailored')}</p>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">{t('sub.footnote')}</p>
    </>
  );
}
