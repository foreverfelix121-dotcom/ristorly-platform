import { Badge, EmptyState, PageHeader } from '@/components/ui/misc';
import { requirePermission } from '@/lib/auth/context';
import { createClient } from '@/lib/supabase/server';
import { formatDate } from '@/lib/utils';
import { getT, pageTitle } from '@/i18n/server';
import type { MemberRow } from '@/types/db';

export const generateMetadata = () => ({ title: pageTitle('nav.team') });

export default async function TeamPage() {
  const { restaurant } = await requirePermission('team.view');
  const { t, locale } = getT();
  const { data, error } = await createClient()
    .from('restaurant_members')
    .select('id,role,is_active,branch_id,created_at,profiles(full_name,email,phone)')
    .eq('restaurant_id', restaurant.id)
    .order('created_at');
  const members = (data ?? []) as unknown as MemberRow[];

  return (
    <>
      <PageHeader title={t('nav.team')} description={t('team.intro')} />
      {error ? (
        <EmptyState title={t('team.loadError')}>{t('err.refreshHint')}</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">{t('team.colName')}</th>
                <th className="px-4 py-2 font-medium">{t('team.colRole')}</th>
                <th className="px-4 py-2 font-medium">{t('team.colStatus')}</th>
                <th className="px-4 py-2 font-medium">{t('team.colJoined')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3"><p className="font-medium">{m.profiles?.full_name ?? t('team.unnamed')}</p><p className="text-xs text-muted">{m.profiles?.email}</p></td>
                  <td className="px-4 py-3">{t(`role.${m.role}`)}</td>
                  <td className="px-4 py-3">{m.is_active ? <Badge tone="success">{t('team.active')}</Badge> : <Badge>{t('team.inactive')}</Badge>}</td>
                  <td className="px-4 py-3 text-muted">{formatDate(m.created_at, restaurant.timezone, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
